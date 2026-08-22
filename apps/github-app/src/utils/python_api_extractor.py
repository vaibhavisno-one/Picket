import sys
import ast
import json
import os
import zipfile
import tarfile
import shutil
import tempfile
from typing import List, Dict, Any, Optional, Set
from dataclasses import dataclass, asdict
from urllib.request import urlopen
from urllib.error import URLError


@dataclass
class ApiSymbol:
    name: str
    kind: str  # "class" | "function" | "method" | "variable" | "module"
    signature: Optional[str] = None
    deprecated: bool = False
    parent: Optional[str] = None


class PythonApiExtractor(ast.NodeVisitor):
    """Extracts public API symbols from Python source files using AST."""
    
    def __init__(self, package_name: str):
        self.package_name = package_name
        self.symbols: List[ApiSymbol] = []
        self.current_class: Optional[str] = None
        self.current_module: Optional[str] = None
        self.imports: Dict[str, str] = {}  # local_name -> full_name
        self.exported_names: Set[str] = set()
        self.seen_names: Set[str] = set()
    
    def visit_Module(self, node: ast.Module):
        # Check for __all__ to determine public exports
        for stmt in node.body:
            if isinstance(stmt, ast.Assign):
                for target in stmt.targets:
                    if isinstance(target, ast.Name) and target.id == "__all__":
                        if isinstance(stmt.value, (ast.List, ast.Tuple)):
                            for elt in stmt.value.elts:
                                if isinstance(elt, ast.Constant) and isinstance(elt.value, str):
                                    self.exported_names.add(elt.value)
        self.generic_visit(node)
    
    def visit_Import(self, node: ast.Import):
        for alias in node.names:
            local_name = alias.asname or alias.name.split(".")[0]
            self.imports[local_name] = alias.name
        self.generic_visit(node)
    
    def visit_ImportFrom(self, node: ast.ImportFrom):
        module = node.module or ""
        for alias in node.names:
            full_name = f"{module}.{alias.name}" if module else alias.name
            local_name = alias.asname or alias.name
            self.imports[local_name] = full_name
        self.generic_visit(node)
    
    def visit_ClassDef(self, node: ast.ClassDef):
        if self._is_private(node.name):
            self.generic_visit(node)
            return
        
        full_name = f"{self.current_module}.{node.name}" if self.current_module else node.name
        if full_name in self.seen_names:
            self.generic_visit(node)
            return
        self.seen_names.add(full_name)
        
        # Check for @deprecated decorator
        deprecated = self._has_deprecated_decorator(node)
        
        # Get base classes for signature info
        bases = [self._get_name(base) for base in node.bases]
        signature = f"({', '.join(bases)})" if bases else None
        
        self.symbols.append(ApiSymbol(
            name=full_name,
            kind="class",
            signature=signature,
            deprecated=deprecated,
            parent=self.current_module
        ))
        
        prev_class = self.current_class
        self.current_class = full_name
        self.generic_visit(node)
        self.current_class = prev_class
    
    def visit_FunctionDef(self, node: ast.FunctionDef):
        if self._is_private(node.name):
            self.generic_visit(node)
            return
        
        if self.current_class:
            # Method
            full_name = f"{self.current_class}.{node.name}"
            kind = "method"
            parent = self.current_class
        else:
            # Module-level function
            full_name = f"{self.current_module}.{node.name}" if self.current_module else node.name
            kind = "function"
            parent = self.current_module
        
        if full_name in self.seen_names:
            self.generic_visit(node)
            return
        self.seen_names.add(full_name)
        
        deprecated = self._has_deprecated_decorator(node)
        signature = self._get_function_signature(node)
        
        self.symbols.append(ApiSymbol(
            name=full_name,
            kind=kind,
            signature=signature,
            deprecated=deprecated,
            parent=parent
        ))
        
        self.generic_visit(node)
    
    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef):
        # Treat async functions the same as regular functions
        self.visit_FunctionDef(node)
    
    def visit_Assign(self, node: ast.Assign):
        # Module-level variable assignments
        if not self.current_class and not self.current_module:
            self.generic_visit(node)
            return
        
        for target in node.targets:
            if isinstance(target, ast.Name) and not self._is_private(target.id):
                full_name = f"{self.current_module}.{target.id}" if self.current_module else target.id
                if full_name in self.seen_names:
                    continue
                self.seen_names.add(full_name)
                
                # Try to infer type from value
                signature = self._infer_type(node.value)
                
                self.symbols.append(ApiSymbol(
                    name=full_name,
                    kind="variable",
                    signature=signature,
                    deprecated=False,
                    parent=self.current_module
                ))
        
        self.generic_visit(node)
    
    def visit_AnnAssign(self, node: ast.AnnAssign):
        # Annotated assignments (with type hints)
        if not self.current_class and not self.current_module:
            self.generic_visit(node)
            return
        
        if isinstance(node.target, ast.Name) and not self._is_private(node.target.id):
            full_name = f"{self.current_module}.{node.target.id}" if self.current_module else node.target.id
            if full_name in self.seen_names:
                self.generic_visit(node)
                return
            self.seen_names.add(full_name)
            
            signature = ast.unparse(node.annotation) if node.annotation else None
            
            self.symbols.append(ApiSymbol(
                name=full_name,
                kind="variable",
                signature=signature,
                deprecated=False,
                parent=self.current_module
            ))
        
        self.generic_visit(node)
    
    def _is_private(self, name: str) -> bool:
        """Check if a name is private (starts with _ but not __dunder__)."""
        return name.startswith("_") and not (name.startswith("__") and name.endswith("__"))
    
    def _has_deprecated_decorator(self, node: ast.AST) -> bool:
        """Check if node has @deprecated decorator."""
        if not hasattr(node, 'decorator_list'):
            return False
        for decorator in node.decorator_list:
            if isinstance(decorator, ast.Name) and decorator.id == "deprecated":
                return True
            if isinstance(decorator, ast.Call):
                if isinstance(decorator.func, ast.Name) and decorator.func.id == "deprecated":
                    return True
                if isinstance(decorator.func, ast.Attribute) and decorator.func.attr == "deprecated":
                    return True
        return False
    
    def _get_function_signature(self, node: ast.FunctionDef) -> str:
        """Extract function signature as string."""
        parts = []
        for arg in node.args.posonlyargs:
            parts.append(arg.arg)
        for arg in node.args.args:
            parts.append(arg.arg)
        if node.args.vararg:
            parts.append(f"*{node.args.vararg.arg}")
        for arg in node.args.kwonlyargs:
            parts.append(arg.arg)
        if node.args.kwarg:
            parts.append(f"**{node.args.kwarg.arg}")
        
        sig = f"({', '.join(parts)})"
        if node.returns:
            sig += f" -> {ast.unparse(node.returns)}"
        return sig
    
    def _get_name(self, node: ast.AST) -> str:
        """Get name from various AST node types."""
        if isinstance(node, ast.Name):
            return node.id
        elif isinstance(node, ast.Attribute):
            return f"{self._get_name(node.value)}.{node.attr}"
        elif isinstance(node, ast.Constant):
            return str(node.value)
        return "?"
    
    def _infer_type(self, node: ast.AST) -> Optional[str]:
        """Infer type from assignment value."""
        if isinstance(node, ast.Constant):
            return type(node.value).__name__
        elif isinstance(node, ast.List):
            return "list"
        elif isinstance(node, ast.Dict):
            return "dict"
        elif isinstance(node, ast.Set):
            return "set"
        elif isinstance(node, ast.Tuple):
            return "tuple"
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name):
                return node.func.id
            elif isinstance(node.func, ast.Attribute):
                return self._get_name(node.func)
        return None


def extract_python_api_surface(package_path: str, package_name: str) -> List[ApiSymbol]:
    """Extract API surface from a Python package directory."""
    all_symbols: List[ApiSymbol] = []
    
    for root, dirs, files in os.walk(package_path):
        # Skip test directories and __pycache__
        dirs[:] = [d for d in dirs if not d.startswith("test") and d != "__pycache__" and d != ".git"]
        
        for file in files:
            if file.endswith(".py") and not file.startswith("test_"):
                file_path = os.path.join(root, file)
                try:
                    with open(file_path, "r", encoding="utf-8") as f:
                        content = f.read()
                    
                    # Determine module name from path
                    rel_path = os.path.relpath(file_path, package_path)
                    module_parts = rel_path.replace(".py", "").split(os.sep)
                    if module_parts[-1] == "__init__":
                        module_parts = module_parts[:-1]
                    module_name = ".".join(module_parts) if module_parts != [""] else package_name
                    
                    tree = ast.parse(content, filename=file_path)
                    extractor = PythonApiExtractor(package_name)
                    extractor.current_module = module_name
                    extractor.visit(tree)
                    all_symbols.extend(extractor.symbols)
                except Exception as e:
                    print(f"Warning: Failed to parse {file_path}: {e}", file=sys.stderr)
    
    # Deduplicate by name
    seen = set()
    unique_symbols = []
    for sym in all_symbols:
        if sym.name not in seen:
            seen.add(sym.name)
            unique_symbols.append(sym)
    
    return unique_symbols


def download_and_extract_pypi_package(package_name: str, version: str, temp_dir: str) -> Optional[str]:
    """Download and extract a package from PyPI. Returns path to extracted package."""
    try:
        # Fetch package metadata to get download URLs
        import json as json_module
        metadata_url = f"https://pypi.org/pypi/{package_name}/{version}/json"
        with urlopen(metadata_url) as response:
            metadata = json_module.load(response)
        
        # Find a suitable distribution file (prefer wheel, fallback to sdist)
        urls = metadata.get("urls", [])
        wheel_url = None
        sdist_url = None
        
        for url_info in urls:
            if url_info["packagetype"] == "bdist_wheel" and wheel_url is None:
                wheel_url = url_info["url"]
            elif url_info["packagetype"] == "sdist" and sdist_url is None:
                sdist_url = url_info["url"]
        
        download_url = wheel_url or sdist_url
        if not download_url:
            print(f"No download URL found for {package_name} {version}", file=sys.stderr)
            return None
        
        # Download
        print(f"Downloading {package_name} {version} from {download_url}", file=sys.stderr)
        with urlopen(download_url) as response:
            data = response.read()
        
        # Save to temp file
        filename = os.path.basename(download_url)
        archive_path = os.path.join(temp_dir, filename)
        with open(archive_path, "wb") as f:
            f.write(data)
        
        # Extract
        extract_dir = os.path.join(temp_dir, f"{package_name}-{version}")
        os.makedirs(extract_dir, exist_ok=True)
        
        if filename.endswith(".whl"):
            with zipfile.ZipFile(archive_path, "r") as zf:
                zf.extractall(extract_dir)
        elif filename.endswith(".tar.gz") or filename.endswith(".tgz"):
            with tarfile.open(archive_path, "r:gz") as tf:
                tf.extractall(extract_dir)
        elif filename.endswith(".zip"):
            with zipfile.ZipFile(archive_path, "r") as zf:
                zf.extractall(extract_dir)
        else:
            print(f"Unknown archive format: {filename}", file=sys.stderr)
            return None
        
        # Find the actual package directory (might be nested)
        for item in os.listdir(extract_dir):
            item_path = os.path.join(extract_dir, item)
            if os.path.isdir(item_path):
                # Check if this looks like a package (has .py files)
                for root, _, files in os.walk(item_path):
                    if any(f.endswith(".py") for f in files):
                        return root
        
        return extract_dir
        
    except Exception as e:
        print(f"Error downloading/extracting {package_name} {version}: {e}", file=sys.stderr)
        return None


def main():
    """CLI entry point for testing."""
    if len(sys.argv) < 3:
        print("Usage: python python_api_extractor.py <package_name> <version> [output_file]", file=sys.stderr)
        sys.exit(1)
    
    package_name = sys.argv[1]
    version = sys.argv[2]
    output_file = sys.argv[3] if len(sys.argv) > 3 else None
    
    with tempfile.TemporaryDirectory() as temp_dir:
        package_path = download_and_extract_pypi_package(package_name, version, temp_dir)
        if not package_path:
            sys.exit(1)
        
        symbols = extract_python_api_surface(package_path, package_name)
        
        result = [asdict(sym) for sym in symbols]
        
        if output_file:
            with open(output_file, "w") as f:
                json.dump(result, f, indent=2)
        else:
            print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()