/**
 * Personal AI OS — Bookmark & Interest Manager
 * Module: Multi-format Bookmark Parsers (Raindrop.io HTML / CSV / JSON & Standard Formats)
 * Zero external dependencies. UMD compatible (browser file:// & Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PAIOS = root.PAIOS || {};
    root.PAIOS.Parsers = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function decodeHtmlEntities(str) {
    if (!str) return '';
    return String(str)
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&nbsp;/g, ' ');
  }

  function parseDateToIso(raw) {
    if (raw === undefined || raw === null || raw === '') return null;
    const str = String(raw).trim();
    if (!str) return null;

    // Unix epoch seconds (10 digits) or milliseconds (13 digits)
    if (/^\d{10}$/.test(str)) {
      const d = new Date(parseInt(str, 10) * 1000);
      return isNaN(d.getTime()) ? null : d.toISOString();
    }
    if (/^\d{13}$/.test(str)) {
      const d = new Date(parseInt(str, 10));
      return isNaN(d.getTime()) ? null : d.toISOString();
    }

    const parsed = new Date(str);
    return isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  function normalizeTags(rawTags) {
    if (!rawTags) return [];
    let list = [];
    if (Array.isArray(rawTags)) {
      list = rawTags;
    } else if (typeof rawTags === 'string') {
      // Raindrop CSV wraps tags in quotes and separates by comma; HTML uses comma-separated TAGS attr
      list = rawTags.split(/[,;|]/);
    }
    const cleaned = [];
    const seen = new Set();
    list.forEach(function (t) {
      const v = String(t || '').trim().replace(/^#/, '');
      if (v && !seen.has(v.toLowerCase())) {
        seen.add(v.toLowerCase());
        cleaned.push(v);
      }
    });
    return cleaned;
  }

  function generateDeterministicId(prefix, index, url) {
    let hash = 2166136261;
    const seed = prefix + '|' + index + '|' + (url || '');
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return prefix + '_' + (hash >>> 0).toString(36);
  }

  /**
   * Parse Netscape Bookmark HTML (Raindrop.io / Chrome / Firefox / Edge / Safari).
   * Preserves nested <DL><DT><H3> folder hierarchy, <A HREF ADD_DATE TAGS IMPORTANT>, and <DD> notes.
   * Works identically in Node.js and browsers without relying on DOMParser quirks.
   */
  function parseHtml(htmlText, sourceName) {
    const text = String(htmlText || '');
    const items = [];
    const warnings = [];
    const folderStack = [];
    let pendingFolder = null;
    let lastItem = null;

    // Tokenize relevant tags in document order
    const tokenRegex = /<(\/?)(dl|dt|h3|a|dd)\b([^>]*)>([\s\S]*?)(?=<\/?(?:dl|dt|h3|a|dd)\b|$)/gi;
    let match;
    let idx = 0;

    while ((match = tokenRegex.exec(text)) !== null) {
      const isClose = match[1] === '/';
      const tag = match[2].toLowerCase();
      const attrsRaw = match[3] || '';
      const trailingText = match[4] || '';

      if (tag === 'dl') {
        if (!isClose) {
          if (pendingFolder) {
            folderStack.push(pendingFolder);
            pendingFolder = null;
          } else {
            folderStack.push(null);
          }
        } else {
          if (folderStack.length > 0) {
            folderStack.pop();
          }
          pendingFolder = null;
        }
        continue;
      }

      if (tag === 'h3' && !isClose) {
        const title = decodeHtmlEntities(trailingText.replace(/<[^>]+>/g, '').trim());
        // Ignore generic root headers like "Bookmarks" or "Bookmarks Bar" only if empty
        if (title) {
          pendingFolder = title;
        }
        lastItem = null;
        continue;
      }

      if (tag === 'a' && !isClose) {
        const attrs = parseHtmlAttributes(attrsRaw);
        const href = decodeHtmlEntities(attrs.href || '').trim();
        const title = decodeHtmlEntities(trailingText.replace(/<[^>]+>/g, '').trim()) || href;

        if (!href) {
          warnings.push('Skipped <a> element without HREF attribute.');
          lastItem = null;
          continue;
        }

        const activeFolders = folderStack.filter(Boolean);
        const folderPath = activeFolders.length ? activeFolders.join(' / ') : 'Unsorted';
        const createdAt = parseDateToIso(attrs.add_date || attrs.last_modified || attrs.created);
        const tags = normalizeTags(decodeHtmlEntities(attrs.tags || ''));
        const favorite = attrs.important === 'true' || attrs.important === '1' || attrs.favorite === 'true';

        idx += 1;
        const item = {
          id: generateDeterministicId('html', idx, href),
          title: title,
          originalUrl: href,
          folder: folderPath,
          tags: tags,
          createdAt: createdAt,
          note: '',
          excerpt: '',
          favorite: favorite,
          readStatus: 'unread',
          provenance: {
            sourceFormat: 'html',
            sourceName: sourceName || 'bookmarks.html',
            importedRow: idx
          }
        };
        items.push(item);
        lastItem = item;
        continue;
      }

      if (tag === 'dd' && !isClose && lastItem) {
        const noteText = decodeHtmlEntities(trailingText.replace(/<[^>]+>/g, '').trim());
        if (noteText) {
          lastItem.note = lastItem.note ? lastItem.note + '\n' + noteText : noteText;
        }
      }
    }

    return {
      format: 'html',
      items: items,
      warnings: warnings
    };
  }

  function parseHtmlAttributes(attrString) {
    const attrs = {};
    const regex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let m;
    while ((m = regex.exec(attrString)) !== null) {
      const key = m[1].toLowerCase();
      attrs[key] = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
    }
    return attrs;
  }

  /**
   * RFC 4180 compliant CSV parser supporting quoted fields, escaped quotes (""), and multiline values.
   */
  function parseCsvRows(csvText) {
    const text = String(csvText || '').replace(/^\uFEFF/, ''); // strip UTF-8 BOM
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field);
          field = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
          i += 1;
        } else if (ch === '\n' || ch === '\r') {
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    return rows.filter(function (r) {
      return r.some(function (cell) { return cell.trim() !== ''; });
    });
  }

  /**
   * Parse Raindrop.io CSV export (official headers: id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite)
   * or generic bookmark CSV files.
   */
  function parseCsv(csvText, sourceName) {
    const rows = parseCsvRows(csvText);
    const items = [];
    const warnings = [];

    if (rows.length < 2) {
      warnings.push('CSV 파일에 헤더와 데이터 행이 충분하지 않습니다.');
      return { format: 'csv', items: items, warnings: warnings };
    }

    const headers = rows[0].map(function (h) {
      return h.trim().toLowerCase();
    });

    function colIndex(candidates) {
      for (let i = 0; i < candidates.length; i++) {
        const idx = headers.indexOf(candidates[i]);
        if (idx !== -1) return idx;
      }
      return -1;
    }

    const idxId = colIndex(['id', '_id']);
    const idxTitle = colIndex(['title', 'name', 'subject']);
    const idxUrl = colIndex(['url', 'link', 'href']);
    const idxFolder = colIndex(['folder', 'collection', 'category', 'group']);
    const idxTags = colIndex(['tags', 'tag', 'labels']);
    const idxCreated = colIndex(['created', 'created_at', 'createdat', 'date', 'add_date']);
    const idxNote = colIndex(['note', 'notes', 'memo', 'comment']);
    const idxExcerpt = colIndex(['excerpt', 'description', 'summary']);
    const idxFavorite = colIndex(['favorite', 'important', 'starred']);
    const idxReadStatus = colIndex(['readstatus', 'read_status', 'status']);

    if (idxUrl === -1) {
      warnings.push('CSV 헤더에서 URL 컬럼(url/link/href)을 찾을 수 없습니다.');
      return { format: 'csv', items: items, warnings: warnings };
    }

    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      const url = (cells[idxUrl] || '').trim();
      if (!url) {
        warnings.push('Row ' + (r + 1) + ': URL이 비어 있어 건너뛰었습니다.');
        continue;
      }

      const rawId = idxId !== -1 ? (cells[idxId] || '').trim() : '';
      const title = (idxTitle !== -1 ? (cells[idxTitle] || '').trim() : '') || url;
      const folder = (idxFolder !== -1 ? (cells[idxFolder] || '').trim() : '') || 'Unsorted';
      const tags = normalizeTags(idxTags !== -1 ? cells[idxTags] : '');
      const createdAt = parseDateToIso(idxCreated !== -1 ? cells[idxCreated] : '');
      const note = idxNote !== -1 ? (cells[idxNote] || '').trim() : '';
      const excerpt = idxExcerpt !== -1 ? (cells[idxExcerpt] || '').trim() : '';
      const favRaw = idxFavorite !== -1 ? (cells[idxFavorite] || '').trim().toLowerCase() : '';
      const favorite = favRaw === 'true' || favRaw === '1' || favRaw === 'yes';
      const statusRaw = idxReadStatus !== -1 ? (cells[idxReadStatus] || '').trim().toLowerCase() : '';
      const readStatus = ['read', 'unread', 'review_later', 'archived_local'].includes(statusRaw)
        ? statusRaw
        : 'unread';

      items.push({
        id: rawId ? 'csv_' + rawId : generateDeterministicId('csv', r, url),
        title: title,
        originalUrl: url,
        folder: folder,
        tags: tags,
        createdAt: createdAt,
        note: note,
        excerpt: excerpt,
        favorite: favorite,
        readStatus: readStatus,
        provenance: {
          sourceFormat: 'csv',
          sourceName: sourceName || 'bookmarks.csv',
          importedRow: r + 1
        }
      });
    }

    return {
      format: 'csv',
      items: items,
      warnings: warnings
    };
  }

  /**
   * Parse JSON bookmark exports:
   * 1. Personal AI OS export (`schema: "personal-ai-os.bookmarks.v1"`, `items: [...]`)
   * 2. Raindrop.io API / Backup JSON (`{ items: [{ _id, link, title, tags, created, collection, ... }] }`)
   * 3. Generic JSON array (`[{ url, title, tags, folder, created }]`)
   */
  function parseJson(jsonText, sourceName) {
    const items = [];
    const warnings = [];
    let data;

    try {
      data = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    } catch (e) {
      warnings.push('JSON 파싱 오류: ' + e.message);
      return { format: 'json', items: items, warnings: warnings };
    }

    let rawList = [];
    let isPersonalAiOs = false;
    let importedTaxonomy = null;

    if (Array.isArray(data)) {
      rawList = data;
    } else if (data && typeof data === 'object') {
      if (data.schema === 'personal-ai-os.bookmarks.v1' && Array.isArray(data.items)) {
        rawList = data.items;
        isPersonalAiOs = true;
        if (Array.isArray(data.taxonomy)) {
          importedTaxonomy = data.taxonomy;
        }
      } else if (Array.isArray(data.items)) {
        rawList = data.items;
      } else if (Array.isArray(data.bookmarks)) {
        rawList = data.bookmarks;
      } else if (Array.isArray(data.raindrops)) {
        rawList = data.raindrops;
      } else {
        warnings.push('지원되는 JSON 배열(items/bookmarks/raindrops)을 찾을 수 없습니다.');
        return { format: 'json', items: items, warnings: warnings };
      }
    }

    rawList.forEach(function (entry, idx) {
      if (!entry || typeof entry !== 'object') return;
      const url = String(entry.originalUrl || entry.url || entry.link || entry.href || '').trim();
      if (!url) {
        warnings.push('JSON 항목 #' + (idx + 1) + ': URL이 없어 건너뛰었습니다.');
        return;
      }

      const rawId = entry.id !== undefined ? entry.id : entry._id;
      const title = String(entry.title || entry.name || url).trim();
      let folder = 'Unsorted';
      if (typeof entry.folder === 'string' && entry.folder.trim()) {
        folder = entry.folder.trim();
      } else if (typeof entry.collection === 'string' && entry.collection.trim()) {
        folder = entry.collection.trim();
      } else if (entry.collection && typeof entry.collection === 'object') {
        folder = entry.collection.title || (entry.collection.$id ? 'Collection #' + entry.collection.$id : 'Unsorted');
      } else if (entry.collectionId !== undefined) {
        folder = 'Collection #' + entry.collectionId;
      }

      const tags = normalizeTags(entry.tags);
      const createdAt = parseDateToIso(entry.createdAt || entry.created || entry.date || entry.lastUpdate);
      const note = String(entry.note || entry.notes || '').trim();
      const excerpt = String(entry.excerpt || entry.description || '').trim();
      const favorite = Boolean(entry.favorite || entry.important);
      const readStatus = ['read', 'unread', 'review_later', 'archived_local'].includes(entry.readStatus)
        ? entry.readStatus
        : 'unread';

      items.push({
        id: rawId ? (String(rawId).startsWith('json_') || isPersonalAiOs ? String(rawId) : 'json_' + rawId) : generateDeterministicId('json', idx + 1, url),
        title: title,
        originalUrl: url,
        folder: folder,
        tags: tags,
        createdAt: createdAt,
        note: note,
        excerpt: excerpt,
        favorite: favorite,
        readStatus: readStatus,
        manualCategory: entry.manualCategory || (isPersonalAiOs && entry.categoryLocked ? entry.category : null),
        provenance: {
          sourceFormat: isPersonalAiOs ? 'personal-ai-os-json' : 'json',
          sourceName: sourceName || 'bookmarks.json',
          importedRow: idx + 1
        }
      });
    });

    return {
      format: isPersonalAiOs ? 'personal-ai-os-json' : 'json',
      items: items,
      warnings: warnings,
      taxonomy: importedTaxonomy
    };
  }

  /**
   * Auto-detect format from filename extension or content signature.
   */
  function parseAuto(content, filename) {
    const name = String(filename || '').toLowerCase();
    const trimmed = String(content || '').trim();

    if (name.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return parseJson(content, filename);
    }
    if (
      name.endsWith('.html') ||
      name.endsWith('.htm') ||
      /<!doctype\s+netscape-bookmark-file/i.test(trimmed) ||
      /<dl\b/i.test(trimmed)
    ) {
      return parseHtml(content, filename);
    }
    if (name.endsWith('.csv') || trimmed.includes(',')) {
      return parseCsv(content, filename);
    }

    return {
      format: 'unknown',
      items: [],
      warnings: ['지원하지 않는 파일 형식입니다. HTML, CSV, JSON 파일만 가져올 수 있습니다.']
    };
  }

  return {
    parseHtml: parseHtml,
    parseCsv: parseCsv,
    parseJson: parseJson,
    parseAuto: parseAuto,
    parseDateToIso: parseDateToIso,
    normalizeTags: normalizeTags
  };
});
