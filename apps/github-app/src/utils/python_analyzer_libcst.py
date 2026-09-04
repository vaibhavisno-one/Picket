"""
Picket Python Analyzer — LibCST version (Phase 10)
Preserves formatting via LibCST concrete syntax tree; extracts vendor call sites
language-agnostic CodeLocation { vendor, symbolPath, startLine, endLine, callSignature, surroundingContext, language }
Supports openai / anthropic / google-generativeai
"""
import sys
import json
import os
import libcst as cst
from typing import Dict, List, Any


class VendorImportCollector(cst.CSTVisitor):
    def __init__(self):
        super().__init__()
        self.imports: Dict[str, Dict[str, str]] = {}
        # stack for scope handling if needed

    def visit_Import(self, node: cst.Import) -> bool:
        for alias in node.names:
            try:
                full_name = cst.Module([]).code_for_node(alias.name).strip()
            except:
                full_name = getattr(alias.name, "value", str(alias.name))
            asname = alias.asname.name.value if alias.asname else full_name.split(".")[0]
            # For `import openai`, asname is openai, full_name is openai
            # For `import google.generativeai as genai`, full_name is google.generativeai, asname is genai
            if full_name == "openai" or full_name.startswith("openai."):
                self.imports[asname] = {"vendor": "openai", "type": "module", "original": full_name}
            elif full_name == "anthropic" or full_name.startswith("anthropic"):
                self.imports[asname] = {"vendor": "anthropic", "type": "module", "original": full_name}
            elif "google" in full_name and "generativeai" in full_name:
                self.imports[asname] = {"vendor": "google-gemini", "type": "module", "original": full_name}
        return False

    def visit_ImportFrom(self, node: cst.ImportFrom) -> bool:
        module = ""
        if node.module:
            # CST ImportFrom.module is a Name or Attribute chain
            try:
                module = "".join(n.value for n in node.module.children) if hasattr(node.module, "children") else str(node.module.value)  # fallback
                # Simpler: use code_for_node
                module = cst.Module([]).code_for_node(node.module)
            except:
                module = ""
            module = module.strip()
        vendor = None
        if "openai" in module:
            vendor = "openai"
        elif "anthropic" in module:
            vendor = "anthropic"
        elif "google" in module and "generativeai" in module:
            vendor = "google-gemini"
        if vendor:
            for alias in node.names:
                if isinstance(alias, cst.ImportStar):
                    continue
                name = alias.name.value
                asname = alias.asname.name.value if alias.asname else name
                self.imports[asname] = {"vendor": vendor, "type": "class", "original": name}
        return False


class VendorCallCollector(cst.CSTVisitor):
    METADATA_DEPENDENCIES = (cst.metadata.PositionProvider,)

    def __init__(self, content: str, imports: Dict[str, Dict[str, str]]):
        super().__init__()
        self.content = content
        self.lines = content.splitlines()
        self.imports = imports
        self.instances: Dict[str, Dict[str, str]] = {}
        self.locations: List[Dict[str, Any]] = []

    def get_surrounding_context(self, start_line, end_line):
        total = len(self.lines)
        start = max(1, start_line - 50)
        end = min(total, end_line + 50)
        return "\n".join(self.lines[start - 1:end])

    def extract_args(self, node: cst.Call):
        args_dict: Dict[str, Any] = {}
        for arg in node.args:
            if arg.keyword:
                kw = arg.keyword.value
                val = arg.value
                if isinstance(val, cst.SimpleString):
                    # strip quotes
                    try:
                        args_dict[kw] = val.evaluated_value
                    except:
                        args_dict[kw] = val.value
                elif isinstance(val, cst.Name):
                    args_dict[kw] = f"var:{val.value}"
                elif isinstance(val, cst.Integer) or isinstance(val, cst.Float) or isinstance(val, cst.Imaginary):
                    args_dict[kw] = val.value
                else:
                    # For CST, try to get code
                    try:
                        args_dict[kw] = val.value if hasattr(val, "value") else "expr"
                    except:
                        args_dict[kw] = "expr"
            else:
                # positional arg — not mapped to keyword
                pass
        return args_dict

    def resolve_attribute_chain(self, node):
        parts: List[str] = []
        curr = node
        while isinstance(curr, cst.Attribute):
            parts.append(curr.attr.value)
            curr = curr.value
        if isinstance(curr, cst.Name):
            parts.append(curr.value)
            parts.reverse()
            return parts[0], ".".join(parts[1:]) if len(parts) > 1 else ""
        return None, None

    # Track instance assignments: need to handle Assign and AnnAssign with libcst
    def visit_Assign(self, node: cst.Assign) -> bool:
        # target is AssignTarget -> target is Name or Attribute
        # value is expression
        if len(node.targets) != 1:
            return True
        target = node.targets[0].target
        if not isinstance(target, cst.Name):
            return True
        var_name = target.value
        value = node.value
        if not isinstance(value, cst.Call):
            return True

        func = value.func
        # Check for imported class constructor: OpenAI() or Anthropic()
        if isinstance(func, cst.Name):
            name = func.value
            if name in self.imports:
                info = self.imports[name]
                if info["type"] == "class":
                    self.instances[var_name] = {"vendor": info["vendor"], "class": info["original"]}
            # Also check factory via instance already? Not here
        elif isinstance(func, cst.Attribute):
            root, attr_path = self.resolve_attribute_chain(func)
            if root and root in self.imports:
                info = self.imports[root]
                if info["type"] == "module":
                    # e.g. openai.OpenAI() or genai.GenerativeModel()
                    self.instances[var_name] = {"vendor": info["vendor"], "class": attr_path}
                    if info["vendor"] == "google-gemini" and attr_path == "GenerativeModel":
                        self.instances[var_name] = {"vendor": "google-gemini", "class": "GenerativeModel"}
            elif root and root in self.instances:
                inst = self.instances[root]
                if inst["vendor"] == "google-gemini" and attr_path == "getGenerativeModel":
                    # model = ai.getGenerativeModel(...)
                    self.instances[var_name] = {"vendor": "google-gemini", "class": "GenerativeModel"}
        return True

    def visit_AnnAssign(self, node: cst.AnnAssign) -> bool:
        target = node.target
        if not isinstance(target, cst.Name):
            return True
        var_name = target.value
        value = node.value
        if not isinstance(value, cst.Call):
            return True
        func = value.func
        if isinstance(func, cst.Name):
            name = func.value
            if name in self.imports and self.imports[name]["type"] == "class":
                info = self.imports[name]
                self.instances[var_name] = {"vendor": info["vendor"], "class": info["original"]}
        elif isinstance(func, cst.Attribute):
            root, attr_path = self.resolve_attribute_chain(func)
            if root and root in self.imports and self.imports[root]["type"] == "module":
                info = self.imports[root]
                self.instances[var_name] = {"vendor": info["vendor"], "class": attr_path}
        return True

    def visit_Call(self, node: cst.Call) -> bool:
        # Check call sites after visiting children (so instances already collected for this Call's position?)
        # Use metadata for line numbers
        try:
            pos = self.get_metadata(cst.metadata.PositionProvider, node)
            start_line = pos.start.line
            end_line = pos.end.line
        except:
            start_line = 1
            end_line = 1

        vendor = None
        symbol_path = None

        func = node.func
        if isinstance(func, cst.Attribute):
            root, attr_path = self.resolve_attribute_chain(func)
            if root:
                if root in self.imports and self.imports[root]["type"] == "module":
                    vendor = self.imports[root]["vendor"]
                    if vendor == "openai":
                        symbol_path = f"OpenAI.{attr_path}" if attr_path else "OpenAI"
                    elif vendor == "anthropic":
                        symbol_path = f"Anthropic.{attr_path}" if attr_path else "Anthropic"
                    elif vendor == "google-gemini":
                        symbol_path = f"GoogleGenerativeAI.{attr_path}" if attr_path else "GoogleGenerativeAI"
                elif root in self.instances:
                    inst = self.instances[root]
                    vendor = inst["vendor"]
                    original_class = inst["class"]
                    if vendor == "openai":
                        symbol_path = f"OpenAI.{attr_path}" if attr_path else "OpenAI"
                    elif vendor == "anthropic":
                        symbol_path = f"Anthropic.{attr_path}" if attr_path else "Anthropic"
                    elif vendor == "google-gemini":
                        # For Gemini, unify to GoogleGenerativeAI.* or GenerativeModel
                        if original_class == "GenerativeModel":
                            symbol_path = f"GoogleGenerativeAI.{attr_path}" if attr_path else "GoogleGenerativeAI"
                        else:
                            symbol_path = f"GoogleGenerativeAI.{attr_path}" if attr_path else "GoogleGenerativeAI"
        # Note: we also catch constructor calls like OpenAI() but those are not tracked as call sites for fixing?
        # Previous analyzer recorded them as well; we keep same but they will be filtered by caller (they look for chat.completions etc)
        # So we include them — but we need to avoid double-counting? We'll include all.

        if vendor and symbol_path:
            call_signature = self.extract_args(node)
            surrounding_context = self.get_surrounding_context(start_line, end_line)
            self.locations.append({
                "vendor": vendor,
                "symbolPath": symbol_path,
                "startLine": start_line,
                "endLine": end_line,
                "callSignature": call_signature,
                "surroundingContext": surrounding_context,
                "language": "python",
            })
        return True


def main():
    if len(sys.argv) < 2:
        print("Usage: python python_analyzer_libcst.py <file_path>", file=sys.stderr)
        sys.exit(1)
    file_path = sys.argv[1]
    if not os.path.exists(file_path):
        print(f"File not found: {file_path}", file=sys.stderr)
        sys.exit(1)
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
        # First pass: collect imports via Simple collector
        module = cst.parse_module(content)
        import_collector = VendorImportCollector()
        module.visit(import_collector)

        # Second pass: collect calls with position metadata
        wrapper = cst.MetadataWrapper(module)
        call_collector = VendorCallCollector(content, import_collector.imports)
        wrapper.visit(call_collector)

        # LibCST preserves formatting, so surroundingContext is already accurate
        # Filter: keep only calls that look like SDK usage (heuristic same as before)
        # We keep all vendor calls; caller will filter by symbol if needed
        print(json.dumps(call_collector.locations, indent=2))
    except Exception as e:
        import traceback
        print(f"Error parsing file with libcst: {e}", file=sys.stderr)
        traceback.print_exc(file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
