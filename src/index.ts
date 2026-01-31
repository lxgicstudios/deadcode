import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, extname, relative } from 'path';

export interface ExportInfo {
  name: string;
  file: string;
  line: number;
  type: 'function' | 'const' | 'class' | 'type' | 'interface' | 'default' | 'variable';
}

export interface ImportInfo {
  name: string;
  from: string;
  file: string;
}

export interface DeadCodeResult {
  unusedExports: ExportInfo[];
  totalExports: number;
  totalImports: number;
  filesScanned: number;
}

const IGNORE_DIRS = ['node_modules', 'dist', 'build', '.git', 'coverage', '.next', '.nuxt'];
const CODE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

/**
 * Get all code files in a directory recursively
 */
export function getCodeFiles(dir: string, baseDir: string = dir): string[] {
  const files: string[] = [];

  try {
    const entries = readdirSync(dir);

    for (const entry of entries) {
      const fullPath = join(dir, entry);
      
      // Skip ignored directories
      if (IGNORE_DIRS.includes(entry)) continue;
      
      // Check if it's a gitignored pattern
      if (entry.startsWith('.') && entry !== '.') continue;

      try {
        const stat = statSync(fullPath);

        if (stat.isDirectory()) {
          files.push(...getCodeFiles(fullPath, baseDir));
        } else if (CODE_EXTENSIONS.includes(extname(entry))) {
          files.push(fullPath);
        }
      } catch {
        // Skip files we can't read
      }
    }
  } catch {
    // Skip directories we can't read
  }

  return files;
}

/**
 * Extract exports from a file
 */
export function extractExports(content: string, filePath: string): ExportInfo[] {
  const exports: ExportInfo[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    // Named exports: export const/let/var/function/class
    const namedMatch = line.match(/^export\s+(const|let|var|function|class|async\s+function)\s+(\w+)/);
    if (namedMatch) {
      const type = namedMatch[1].includes('function') ? 'function' :
                   namedMatch[1] === 'class' ? 'class' : 'const';
      exports.push({
        name: namedMatch[2],
        file: filePath,
        line: lineNum,
        type: type as ExportInfo['type']
      });
      continue;
    }

    // Type exports: export type/interface
    const typeMatch = line.match(/^export\s+(type|interface)\s+(\w+)/);
    if (typeMatch) {
      exports.push({
        name: typeMatch[2],
        file: filePath,
        line: lineNum,
        type: typeMatch[1] as 'type' | 'interface'
      });
      continue;
    }

    // Default export with name: export default function/class Name
    const defaultNamedMatch = line.match(/^export\s+default\s+(function|class|async\s+function)\s+(\w+)/);
    if (defaultNamedMatch) {
      exports.push({
        name: defaultNamedMatch[2],
        file: filePath,
        line: lineNum,
        type: 'default'
      });
      continue;
    }

    // Default export: export default
    if (/^export\s+default\s+/.test(line)) {
      exports.push({
        name: 'default',
        file: filePath,
        line: lineNum,
        type: 'default'
      });
      continue;
    }

    // Re-exports: export { name } from './file'
    const reexportMatch = line.match(/^export\s*\{([^}]+)\}/);
    if (reexportMatch) {
      const names = reexportMatch[1].split(',').map(n => {
        const parts = n.trim().split(/\s+as\s+/);
        return parts[parts.length - 1].trim();
      });
      
      for (const name of names) {
        if (name && name !== '*') {
          exports.push({
            name,
            file: filePath,
            line: lineNum,
            type: 'variable'
          });
        }
      }
      continue;
    }
  }

  return exports;
}

/**
 * Extract imports from a file
 */
export function extractImports(content: string, filePath: string): ImportInfo[] {
  const imports: ImportInfo[] = [];
  
  // Named imports: import { a, b } from 'module'
  const namedImportRegex = /import\s*\{([^}]+)\}\s*from\s*['"](.*?)['"]/g;
  let match;
  
  while ((match = namedImportRegex.exec(content)) !== null) {
    const names = match[1].split(',').map(n => {
      const parts = n.trim().split(/\s+as\s+/);
      return parts[0].trim();
    });
    
    for (const name of names) {
      if (name) {
        imports.push({
          name,
          from: match[2],
          file: filePath
        });
      }
    }
  }

  // Default imports: import Name from 'module'
  const defaultImportRegex = /import\s+(\w+)\s*(?:,\s*\{[^}]*\})?\s*from\s*['"](.*?)['"]/g;
  
  while ((match = defaultImportRegex.exec(content)) !== null) {
    imports.push({
      name: 'default',
      from: match[2],
      file: filePath
    });
  }

  // Dynamic imports: import('module')
  const dynamicImportRegex = /import\(['"](.*?)['"]\)/g;
  while ((match = dynamicImportRegex.exec(content)) !== null) {
    imports.push({
      name: '*',
      from: match[1],
      file: filePath
    });
  }

  // require: require('module')
  const requireRegex = /require\(['"](.*?)['"]\)/g;
  while ((match = requireRegex.exec(content)) !== null) {
    imports.push({
      name: '*',
      from: match[1],
      file: filePath
    });
  }

  return imports;
}

/**
 * Check if an export is used anywhere
 */
function isExportUsed(
  exp: ExportInfo, 
  allImports: ImportInfo[], 
  allFiles: Map<string, string>
): boolean {
  // Check if it's imported anywhere
  const isImported = allImports.some(imp => {
    // Same file doesn't count
    if (imp.file === exp.file) return false;
    
    // Check if the import path could match the export file
    if (exp.type === 'default') {
      return imp.name === 'default' && imp.from.includes(getBaseName(exp.file));
    }
    
    return imp.name === exp.name;
  });

  if (isImported) return true;

  // Check for direct usage in other files (for re-exports without import statement)
  for (const [file, content] of allFiles) {
    if (file === exp.file) continue;
    
    // Simple heuristic: check if the name appears in other files
    const regex = new RegExp(`\\b${exp.name}\\b`);
    if (regex.test(content)) {
      return true;
    }
  }

  return false;
}

function getBaseName(filePath: string): string {
  const parts = filePath.split('/');
  const fileName = parts[parts.length - 1];
  return fileName.replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/, '');
}

/**
 * Find dead code in a directory
 */
export function findDeadCode(dir: string, options: { ignorePatterns?: string[] } = {}): DeadCodeResult {
  const files = getCodeFiles(dir);
  const allExports: ExportInfo[] = [];
  const allImports: ImportInfo[] = [];
  const fileContents = new Map<string, string>();

  // First pass: collect all exports and imports
  for (const file of files) {
    try {
      const content = readFileSync(file, 'utf-8');
      fileContents.set(file, content);
      
      const exports = extractExports(content, file);
      const imports = extractImports(content, file);

      allExports.push(...exports);
      allImports.push(...imports);
    } catch {
      // Skip files we can't read
    }
  }

  // Second pass: find unused exports
  const unusedExports: ExportInfo[] = [];

  for (const exp of allExports) {
    // Skip index files (they're usually re-export hubs)
    if (exp.file.includes('index.')) continue;
    
    // Skip test files
    if (exp.file.includes('.test.') || exp.file.includes('.spec.')) continue;

    // Skip files in ignore patterns
    if (options.ignorePatterns?.some(p => exp.file.includes(p))) continue;

    // Check if used
    if (!isExportUsed(exp, allImports, fileContents)) {
      unusedExports.push(exp);
    }
  }

  return {
    unusedExports,
    totalExports: allExports.length,
    totalImports: allImports.length,
    filesScanned: files.length
  };
}
