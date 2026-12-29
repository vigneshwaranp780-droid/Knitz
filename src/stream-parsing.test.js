'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  inferLanguageFromFilename,
  inferMimeTypeFromFilename,
  extractPartialToolJsonFields,
  isFileInputAcceptCompatible
} = require('../src/stream-parsing');

describe('inferLanguageFromFilename', () => {
  it('returns fallback when filename is empty or missing', () => {
    assert.equal(inferLanguageFromFilename(''), 'txt');
    assert.equal(inferLanguageFromFilename(null, 'python'), 'python');
    assert.equal(inferLanguageFromFilename(undefined), 'txt');
  });

  it('maps known extensions case-insensitively', () => {
    assert.equal(inferLanguageFromFilename('app.js'), 'javascript');
    assert.equal(inferLanguageFromFilename('Component.JSX'), 'jsx');
    assert.equal(inferLanguageFromFilename('index.ts'), 'typescript');
    assert.equal(inferLanguageFromFilename('App.TSX'), 'tsx');
    assert.equal(inferLanguageFromFilename('script.py'), 'python');
    assert.equal(inferLanguageFromFilename('run.sh'), 'bash');
    assert.equal(inferLanguageFromFilename('config.yml'), 'yaml');
    assert.equal(inferLanguageFromFilename('README.MD'), 'markdown');
    assert.equal(inferLanguageFromFilename('main.rs'), 'rust');
  });

  it('returns lowercased unmapped extensions as-is', () => {
    assert.equal(inferLanguageFromFilename('index.HTML'), 'html');
    assert.equal(inferLanguageFromFilename('data.json'), 'json');
    assert.equal(inferLanguageFromFilename('style.CSS'), 'css');
  });

  it('handles POSIX and Windows paths, dotfiles, and missing extensions', () => {
    assert.equal(inferLanguageFromFilename('/home/user/project/app.py'), 'python');
    assert.equal(inferLanguageFromFilename('C:\\Users\\dev\\deploy.sh'), 'bash');
    assert.equal(inferLanguageFromFilename('dir/sub/'), 'txt');
    assert.equal(inferLanguageFromFilename('Makefile'), 'txt');
    assert.equal(inferLanguageFromFilename('Makefile', 'bash'), 'bash');
    assert.equal(inferLanguageFromFilename('.gitignore'), 'txt');
    assert.equal(inferLanguageFromFilename('.eslintrc.json'), 'json');
    assert.equal(inferLanguageFromFilename('bundle.test.js'), 'javascript');
    assert.equal(inferLanguageFromFilename('trailing.'), 'txt');
  });
});

describe('inferMimeTypeFromFilename', () => {
  it('maps known document, web, code, image, and archive extensions', () => {
    const cases = {
      'report.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'legacy.doc': 'application/msword',
      'sheet.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'data.xls': 'application/vnd.ms-excel',
      'deck.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'deck.ppt': 'application/vnd.ms-powerpoint',
      'doc.pdf': 'application/pdf',
      'note.odt': 'application/vnd.oasis.opendocument.text',
      'calc.ods': 'application/vnd.oasis.opendocument.spreadsheet',
      'show.odp': 'application/vnd.oasis.opendocument.presentation',
      'doc.rtf': 'application/rtf',
      'table.csv': 'text/csv',
      'table.tsv': 'text/tab-separated-values',
      'readme.txt': 'text/plain',
      'readme.md': 'text/markdown',
      'config.json': 'application/json',
      'page.html': 'text/html',
      'page.htm': 'text/html',
      'site.css': 'text/css',
      'app.js': 'text/javascript',
      'app.mjs': 'text/javascript',
      'app.ts': 'text/typescript',
      'app.py': 'text/x-python',
      'feed.xml': 'application/xml',
      'icon.svg': 'image/svg+xml',
      'pic.png': 'image/png',
      'pic.jpg': 'image/jpeg',
      'pic.jpeg': 'image/jpeg',
      'pic.webp': 'image/webp',
      'anim.gif': 'image/gif',
      'archive.zip': 'application/zip'
    };

    for (const [filename, expected] of Object.entries(cases)) {
      assert.equal(inferMimeTypeFromFilename(filename), expected, filename);
    }
  });

  it('handles paths and uppercase extensions', () => {
    assert.equal(inferMimeTypeFromFilename('/tmp/REPORT.PDF'), 'application/pdf');
    assert.equal(inferMimeTypeFromFilename('C:\\docs\\Photo.JPEG'), 'image/jpeg');
  });

  it('returns fallback for unknown, missing, or extensionless names', () => {
    assert.equal(inferMimeTypeFromFilename('file.unknown'), 'application/octet-stream');
    assert.equal(inferMimeTypeFromFilename('file.unknown', ''), '');
    assert.equal(inferMimeTypeFromFilename(''), 'application/octet-stream');
    assert.equal(inferMimeTypeFromFilename(null), 'application/octet-stream');
    assert.equal(inferMimeTypeFromFilename(undefined), 'application/octet-stream');
    assert.equal(inferMimeTypeFromFilename('LICENSE'), 'application/octet-stream');
    assert.equal(inferMimeTypeFromFilename('.env'), 'application/octet-stream');
    assert.equal(inferMimeTypeFromFilename('file.'), 'application/octet-stream');
    assert.equal(inferMimeTypeFromFilename('folder/'), 'application/octet-stream');
  });
});

describe('extractPartialToolJsonFields', () => {
  it('returns null for empty or whitespace-only input', () => {
    assert.equal(extractPartialToolJsonFields(), null);
    assert.equal(extractPartialToolJsonFields(''), null);
    assert.equal(extractPartialToolJsonFields('   \n\t  '), null);
  });

  it('extracts fields from complete JSON tool payloads', () => {
    const payload = JSON.stringify({
      path: 'index.html',
      language: 'text/html',
      code: '<h1>Hi</h1>'
    });
    assert.deepEqual(extractPartialToolJsonFields(payload, 'artifact'), {
      toolName: 'artifact',
      title: 'index.html',
      language: 'html',
      inputScript: '<h1>Hi</h1>',
      isTruncatedJson: false
    });
  });

  it('supports title, script, and language/type aliases in complete payloads', () => {
    assert.deepEqual(
      extractPartialToolJsonFields(JSON.stringify({ file_path: 'a.py', file_text: 'print(1)' })),
      { toolName: 'script', title: 'a.py', language: 'python', inputScript: 'print(1)', isTruncatedJson: false }
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ filename: 's.css', type: 'text/css', content: 'body{}' })).language,
      'css'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ title: 'App', type: 'application/vnd.ant.react', new_str: 'export default 1;' })).language,
      'javascript'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ name: 'types', type: 'typescript', text: 'type A = string;' })).language,
      'typescript'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ id: 'logo', type: 'image/svg+xml', body: '<svg/>' })).language,
      'svg'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ title: 'notes', language: 'markdown', script: '# Hello' })).language,
      'markdown'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ language: 'sql', python: 'SELECT 1;' })).language,
      'sql'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ language: 'yaml', content: 'a: 1' })).language,
      'yaml'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ path: 'lib.rs', content: 'fn main() {}' })).language,
      'rust'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ language: 'ruby', content: 'puts 1' })).language,
      'ruby'
    );
    assert.equal(
      extractPartialToolJsonFields(JSON.stringify({ language: 'application/octet-stream', content: 'x' })).language,
      'python'
    );
  });

  it('ignores short command strings (<= 12 chars) in complete JSON payloads', () => {
    assert.deepEqual(
      extractPartialToolJsonFields(JSON.stringify({ command: 'ls -la' }), 'bash'),
      { toolName: 'bash', title: '', language: 'bash', inputScript: '', isTruncatedJson: false }
    );
    assert.deepEqual(
      extractPartialToolJsonFields(JSON.stringify({ command: 'echo "hello world"' }), 'bash'),
      { toolName: 'bash', title: '', language: 'bash', inputScript: 'echo "hello world"', isTruncatedJson: false }
    );
  });

  it('recovers fields and unescapes characters from truncated JSON payloads', () => {
    const truncated = String.raw`{"filename": "widget.html", "language": "text/html", "code": "<div class=\"box\">\n\tA\\B\/C\r\n\u003c/div>`;
    assert.deepEqual(extractPartialToolJsonFields(truncated, 'artifact'), {
      toolName: 'artifact',
      title: 'widget.html',
      language: 'html',
      inputScript: '<div class="box">\n\tA\\B/C\r\n</div>',
      isTruncatedJson: true
    });
  });

  it('leaves malformed unicode escapes and trailing backslashes intact in truncated JSON', () => {
    const truncated = '{"title": "test.js", "code": "\\u12\\uZZZZ\\';
    assert.deepEqual(extractPartialToolJsonFields(truncated), {
      toolName: 'script',
      title: 'test.js',
      language: 'javascript',
      inputScript: '\\u12\\uZZZZ\\',
      isTruncatedJson: true
    });
  });

  it('matches field names case-insensitively and falls back to raw text when no code field exists', () => {
    assert.deepEqual(
      extractPartialToolJsonFields('{"PATH": "run.sh", "CODE": "echo hi'),
      { toolName: 'script', title: 'run.sh', language: 'bash', inputScript: 'echo hi', isTruncatedJson: true }
    );

    const noCode = '{"path": "app.py", "other": "val';
    assert.deepEqual(extractPartialToolJsonFields(noCode), {
      toolName: 'script',
      title: 'app.py',
      language: 'python',
      inputScript: noCode,
      isTruncatedJson: true
    });

    assert.deepEqual(
      extractPartialToolJsonFields('{"command": "ls -la', 'bash'),
      { toolName: 'bash', title: '', language: 'bash', inputScript: 'ls -la', isTruncatedJson: true }
    );
  });
});

describe('isFileInputAcceptCompatible', () => {
  it('returns true for empty, missing, or wildcard accept attributes', () => {
    const txt = [{ name: 'a.txt', type: 'text/plain' }];
    assert.equal(isFileInputAcceptCompatible('', txt), true);
    assert.equal(isFileInputAcceptCompatible(null, txt), true);
    assert.equal(isFileInputAcceptCompatible(undefined, txt), true);
    assert.equal(isFileInputAcceptCompatible('   ', txt), true);
    assert.equal(isFileInputAcceptCompatible('*/*', txt), true);
    assert.equal(isFileInputAcceptCompatible('*', txt), true);
    assert.equal(isFileInputAcceptCompatible(', , ', txt), true);
    assert.equal(isFileInputAcceptCompatible('.png, */*', txt), true);
  });

  it('returns true when file list is empty or not an array', () => {
    assert.equal(isFileInputAcceptCompatible('image/*', []), true);
    assert.equal(isFileInputAcceptCompatible('image/*'), true);
    assert.equal(isFileInputAcceptCompatible('image/*', null), true);
  });

  it('matches extension tokens case-insensitively', () => {
    assert.equal(isFileInputAcceptCompatible('.png, .jpg', [{ name: 'photo.PNG' }]), true);
    assert.equal(isFileInputAcceptCompatible('.png, .jpg', [{ filename: 'notes.txt', type: 'text/plain' }]), false);
  });

  it('matches MIME wildcards using explicit or inferred MIME types', () => {
    assert.equal(isFileInputAcceptCompatible('image/*', [{ name: 'a.png', type: 'image/png' }]), true);
    assert.equal(isFileInputAcceptCompatible('image/*', [{ filename: 'a', mimeType: 'image/webp' }]), true);
    assert.equal(isFileInputAcceptCompatible('image/*', [{ name: 'a.jpg', type: '' }]), true);
    assert.equal(isFileInputAcceptCompatible('image/*', [{ name: 'a.png', type: 'application/octet-stream' }]), true);
    assert.equal(isFileInputAcceptCompatible('image/*', [{ name: 'handoff.md', type: 'text/markdown' }]), false);
    assert.equal(isFileInputAcceptCompatible('image/*', [{ name: 'handoff.md', type: 'application/octet-stream' }]), false);
    assert.equal(isFileInputAcceptCompatible('text/*', [{ name: 'notes.md', type: 'application/octet-stream' }]), true);
  });

  it('matches exact MIME types and handles mixed lists across multiple files', () => {
    assert.equal(
      isFileInputAcceptCompatible('application/pdf', [{ name: 'report.pdf', type: 'application/pdf' }]),
      true
    );
    assert.equal(
      isFileInputAcceptCompatible('application/pdf', [{ name: 'report.pdf', type: '' }]),
      true
    );
    assert.equal(
      isFileInputAcceptCompatible(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        [{ name: 'spec.docx', type: 'application/octet-stream' }]
      ),
      true
    );
    assert.equal(
      isFileInputAcceptCompatible('application/pdf', [{ name: 'notes.txt', type: 'text/plain' }]),
      false
    );
    assert.equal(
      isFileInputAcceptCompatible('image/*, .pdf, text/plain', [
        { name: 'a.png', type: 'image/png' },
        { name: 'b.pdf', type: '' },
        { name: 'c.txt', type: 'text/plain' }
      ]),
      true
    );
    assert.equal(
      isFileInputAcceptCompatible('image/*', [
        { name: 'a.png', type: 'image/png' },
        { name: 'b.txt', type: 'text/plain' }
      ]),
      false
    );
  });

  it('returns false when file metadata is missing or cannot satisfy accept tokens', () => {
    assert.equal(isFileInputAcceptCompatible('image/*', [{ name: 'README' }]), false);
    assert.equal(isFileInputAcceptCompatible('.png', [null]), false);
  });
});
