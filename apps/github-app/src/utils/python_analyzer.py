import sys
import ast
import json
import os

class PythonAnalyzer(ast.NodeVisitor):
    def __init__(self, content):
        self.content = content
        self.lines = content.splitlines()
        self.locations = []
        
        # Maps local variable names to vendor info
        # Structure: name -> {"vendor": str, "class": str}
        self.instances = {}
        
        # Maps imported module names or aliased classes to vendor and original class
        self.imports = {}

    def get_surrounding_context(self, start_line, end_line):
        total_lines = len(self.lines)
        # 1-indexed conversion
        start = max(1, start_line - 50)
        end = min(total_lines, end_line + 50)
        
        context_lines = self.lines[start - 1 : end]
        return "\n".join(context_lines)

    def extract_args(self, node):
        args_dict = {}
        # Parse keyword arguments
        for kw in node.keywords:
            if isinstance(kw.value, ast.Constant):
                args_dict[kw.arg] = kw.value.value
            elif isinstance(kw.value, ast.Name):
                args_dict[kw.arg] = f"var:{kw.value.id}"
            else:
                args_dict[kw.arg] = "expr"
        return args_dict

    def resolve_attribute_chain(self, node):
        """Helper to resolve a.b.c attribute access chain and get the root name"""
        parts = []
        curr = node
        while isinstance(curr, ast.Attribute):
            parts.append(curr.attr)
            curr = curr.value
            
        if isinstance(curr, ast.Name):
            parts.append(curr.id)
            parts.reverse()
            return parts[0], ".".join(parts[1:])
        return None, None

    def visit_Import(self, node):
        for alias in node.names:
            name = alias.name
            asname = alias.asname or name
            if name == "openai":
                self.imports[asname] = {"vendor": "openai", "type": "module"}
            elif name == "anthropic":
                self.imports[asname] = {"vendor": "anthropic", "type": "module"}
            elif name == "google.generativeai" or name == "google-generativeai":
                self.imports[asname] = {"vendor": "google-gemini", "type": "module"}
        self.generic_visit(node)

    def visit_ImportFrom(self, node):
        module = node.module
        if not module:
            self.generic_visit(node)
            return
            
        vendor = None
        if "openai" in module:
            vendor = "openai"
        elif "anthropic" in module:
            vendor = "anthropic"
        elif "google" in module and "generativeai" in module:
            vendor = "google-gemini"
            
        if vendor:
            for alias in node.names:
                name = alias.name
                asname = alias.asname or name
                self.imports[asname] = {"vendor": vendor, "type": "class", "original": name}
        self.generic_visit(node)

    def visit_Assign(self, node):
        # We need to trace variable assignments to constructors
        # E.g. client = OpenAI() or client = openai.OpenAI()
        self.generic_visit(node)
        
        if not isinstance(node.value, ast.Call):
            return
            
        # Target variable names
        targets = []
        for target in node.targets:
            if isinstance(target, ast.Name):
                targets.append(target.id)
                
        if not targets:
            return
            
        call_node = node.value
        constructor_name = None
        
        if isinstance(call_node.func, ast.Name):
            constructor_name = call_node.func.id
            if constructor_name in self.imports:
                info = self.imports[constructor_name]
                if info["type"] == "class":
                    for t in targets:
                        self.instances[t] = {"vendor": info["vendor"], "class": info["original"]}
        elif isinstance(call_node.func, ast.Attribute):
            root_name, attr_path = self.resolve_attribute_chain(call_node.func)
            if root_name in self.imports:
                info = self.imports[root_name]
                if info["type"] == "module":
                    for t in targets:
                        self.instances[t] = {"vendor": info["vendor"], "class": attr_path}
                    
                    # Handle Gemini specifically where genai.GenerativeModel() creates a model instance
                    if info["vendor"] == "google-gemini" and attr_path == "GenerativeModel":
                        for t in targets:
                            self.instances[t] = {"vendor": "google-gemini", "class": "GenerativeModel"}

    def visit_Call(self, node):
        self.generic_visit(node)
        
        # Check call sites
        vendor = None
        symbol_path = None
        
        if isinstance(node.func, ast.Attribute):
            root_name, attr_path = self.resolve_attribute_chain(node.func)
            if root_name:
                # 1. Direct call on imported module (e.g. openai.chat.completions.create)
                if root_name in self.imports and self.imports[root_name]["type"] == "module":
                    vendor = self.imports[root_name]["vendor"]
                    if vendor == "openai":
                        symbol_path = f"OpenAI.{attr_path}"
                    elif vendor == "anthropic":
                        symbol_path = f"Anthropic.{attr_path}"
                    elif vendor == "google-gemini":
                        symbol_path = f"GoogleGenerativeAI.{attr_path}"
                # 2. Call on instance (e.g. client.chat.completions.create)
                elif root_name in self.instances:
                    inst = self.instances[root_name]
                    vendor = inst["vendor"]
                    original_class = inst["class"]
                    
                    # Map to conventional symbol paths
                    if vendor == "openai":
                        symbol_path = f"OpenAI.{attr_path}"
                    elif vendor == "anthropic":
                        symbol_path = f"Anthropic.{attr_path}"
                    elif vendor == "google-gemini":
                        if original_class == "GenerativeModel":
                            symbol_path = f"GoogleGenerativeAI.{attr_path}"
                        else:
                            symbol_path = f"GoogleGenerativeAI.{attr_path}"
                            
        if vendor and symbol_path:
            start_line = node.lineno
            end_line = getattr(node, "end_lineno", start_line)
            
            call_signature = self.extract_args(node)
            surrounding_context = self.get_surrounding_context(start_line, end_line)
            
            self.locations.append({
                "vendor": vendor,
                "symbolPath": symbol_path,
                "startLine": start_line,
                "endLine": end_line,
                "callSignature": call_signature,
                "surroundingContext": surrounding_context
            })

def main():
    if len(sys.argv) < 2:
        print("Usage: python python_analyzer.py <file_path>", file=sys.stderr)
        sys.exit(1)
        
    file_path = sys.argv[1]
    if not os.path.exists(file_path):
        print(f"File not found: {file_path}", file=sys.stderr)
        sys.exit(1)
        
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
            
        tree = ast.parse(content, filename=file_path)
        analyzer = PythonAnalyzer(content)
        analyzer.visit(tree)
        
        print(json.dumps(analyzer.locations, indent=2))
    except Exception as e:
        print(f"Error parsing file: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
