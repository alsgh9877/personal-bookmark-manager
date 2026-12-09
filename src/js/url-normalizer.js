/**
 * Personal AI OS — Bookmark & Interest Manager
 * Module: URL Normalizer & Duplicate Detector
 * Zero external dependencies. UMD compatible (browser file:// & Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PAIOS = root.PAIOS || {};
    root.PAIOS.UrlNormalizer = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TRACKING_PARAMS = new Set([
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
    'utm_reader', 'utm_name', 'utm_pubreferrer', 'utm_swu',
    'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid',
    'mc_cid', 'mc_eid', 'igshid', 'si', 's', 'ref', 'ref_src', 'ref_url',
    'spm', 'source', 'yclid', '_hsenc', '_hsmi', 'mkt_tok', 'vero_id', 'oly_enc_id'
  ]);

  /**
   * Normalize a URL for deterministic deduplication.
   * - Lowercases scheme and hostname
   * - Unifies http -> https (for canonical comparison)
   * - Strips leading "www." and "m." mobile prefix (optional, www. by default)
   * - Removes default ports (:80, :443)
   * - Strips known tracking query parameters (utm_*, fbclid, gclid, etc.)
   * - Sorts remaining query parameters alphabetically
   * - Removes trailing slash on non-root paths and removes URL fragments (#...)
   * - Collapses duplicate slashes in pathname
   */
  function normalizeUrl(rawUrl, options) {
    const opts = Object.assign(
      {
        unifyProtocolToHttps: true,
        stripWww: true,
        stripFragment: true,
        stripTrackingParams: true,
        stripTrailingSlash: true
      },
      options || {}
    );

    if (!rawUrl || typeof rawUrl !== 'string') {
      return { normalized: '', domain: '', valid: false, reason: 'empty' };
    }

    let candidate = rawUrl.trim();
    if (!candidate) {
      return { normalized: '', domain: '', valid: false, reason: 'empty' };
    }

    // Add scheme if missing (e.g. "example.com/path")
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
      if (candidate.startsWith('//')) {
        candidate = 'https:' + candidate;
      } else if (/^[\w.-]+\.[a-zA-Z]{2,}(\/|$)/.test(candidate)) {
        candidate = 'https://' + candidate;
      }
    }

    let parsed;
    try {
      parsed = new URL(candidate);
    } catch (e) {
      return {
        normalized: candidate.toLowerCase(),
        domain: '',
        valid: false,
        reason: 'invalid_url'
      };
    }

    // Only normalize http/https thoroughly; keep other schemes intact
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        normalized: parsed.href,
        domain: parsed.hostname || '',
        valid: true,
        reason: 'non_http'
      };
    }

    let protocol = parsed.protocol.toLowerCase();
    if (opts.unifyProtocolToHttps && protocol === 'http:') {
      protocol = 'https:';
    }

    let hostname = parsed.hostname.toLowerCase();
    if (opts.stripWww && hostname.startsWith('www.')) {
      hostname = hostname.slice(4);
    }

    let port = parsed.port;
    if ((protocol === 'https:' && port === '443') || (protocol === 'http:' && port === '80')) {
      port = '';
    }

    // Collapse multiple slashes in pathname
    let pathname = parsed.pathname.replace(/\/{2,}/g, '/');
    // Remove common index filenames
    pathname = pathname.replace(/\/(index\.html?|default\.aspx?)$/i, '/');
    if (opts.stripTrailingSlash && pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1);
    }

    // Filter and sort query params
    const keptParams = [];
    parsed.searchParams.forEach(function (value, key) {
      const lowerKey = key.toLowerCase();
      if (opts.stripTrackingParams && (TRACKING_PARAMS.has(lowerKey) || lowerKey.startsWith('utm_'))) {
        return;
      }
      keptParams.push([key, value]);
    });
    keptParams.sort(function (a, b) {
      if (a[0] === b[0]) return a[1].localeCompare(b[1]);
      return a[0].localeCompare(b[0]);
    });

    const queryString = keptParams.length
      ? '?' + keptParams.map(function (kv) {
          return encodeURIComponent(kv[0]) + (kv[1] !== '' ? '=' + encodeURIComponent(kv[1]) : '');
        }).join('&')
      : '';

    const hash = opts.stripFragment ? '' : parsed.hash;
    const hostPort = port ? hostname + ':' + port : hostname;
    const normalized = protocol + '//' + hostPort + pathname + queryString + hash;

    return {
      normalized: normalized,
      domain: hostname,
      valid: true,
      removedTrackingCount: Array.from(parsed.searchParams.keys()).length - keptParams.length
    };
  }

  /**
   * Detect duplicate bookmarks non-destructively.
   * Never deletes items; annotates each item with duplicateGroupId, isDuplicate, duplicateOf,
   * and returns summary duplicate groups.
   */
  function detectDuplicates(bookmarks) {
    const groupMap = new Map();

    const annotated = bookmarks.map(function (item) {
      const norm = normalizeUrl(item.originalUrl || item.url || '');
      const key = norm.normalized || ('__invalid__' + item.id);
      if (!groupMap.has(key)) {
        groupMap.set(key, []);
      }
      const enriched = Object.assign({}, item, {
        originalUrl: item.originalUrl || item.url || '',
        normalizedUrl: norm.normalized,
        domain: item.domain || norm.domain,
        urlValid: norm.valid,
        removedTrackingCount: norm.removedTrackingCount || 0
      });
      groupMap.get(key).push(enriched);
      return enriched;
    });

    const duplicateGroups = [];
    let duplicateItemCount = 0;

    groupMap.forEach(function (members, normalizedUrl) {
      if (members.length <= 1) {
        members[0].isDuplicate = false;
        members[0].duplicateOf = null;
        members[0].duplicateGroupId = null;
        members[0].duplicateCount = 1;
        return;
      }

      // Deterministic primary selection: earliest createdAt, fallback to richest metadata (tags+note)
      const sorted = members.slice().sort(function (a, b) {
        const ta = a.createdAt ? Date.parse(a.createdAt) : Number.MAX_SAFE_INTEGER;
        const tb = b.createdAt ? Date.parse(b.createdAt) : Number.MAX_SAFE_INTEGER;
        if (ta !== tb) return ta - tb;
        const scoreA = (a.tags ? a.tags.length : 0) + (a.note ? 2 : 0) + (a.folder ? 1 : 0);
        const scoreB = (b.tags ? b.tags.length : 0) + (b.note ? 2 : 0) + (b.folder ? 1 : 0);
        return scoreB - scoreA;
      });

      const primary = sorted[0];
      const groupId = 'dup_' + (duplicateGroups.length + 1);
      const mergedTags = Array.from(
        new Set(
          sorted.reduce(function (acc, m) {
            return acc.concat(m.tags || []);
          }, [])
        )
      );

      sorted.forEach(function (member, idx) {
        member.duplicateGroupId = groupId;
        member.duplicateCount = sorted.length;
        if (idx === 0) {
          member.isDuplicate = false;
          member.duplicateOf = null;
          member.mergedTagSuggestions = mergedTags;
        } else {
          member.isDuplicate = true;
          member.duplicateOf = primary.id;
          duplicateItemCount += 1;
        }
      });

      duplicateGroups.push({
        groupId: groupId,
        normalizedUrl: normalizedUrl,
        primaryId: primary.id,
        primaryTitle: primary.title,
        count: sorted.length,
        mergedTags: mergedTags,
        members: sorted.map(function (m) {
          return {
            id: m.id,
            title: m.title,
            originalUrl: m.originalUrl,
            folder: m.folder,
            createdAt: m.createdAt,
            sourceFormat: m.provenance ? m.provenance.sourceFormat : 'unknown'
          };
        })
      });
    });

    return {
      items: annotated,
      duplicateGroups: duplicateGroups,
      stats: {
        totalItems: annotated.length,
        uniqueUrlCount: groupMap.size,
        duplicateGroupCount: duplicateGroups.length,
        duplicateItemCount: duplicateItemCount
      }
    };
  }

  return {
    TRACKING_PARAMS: Array.from(TRACKING_PARAMS),
    normalizeUrl: normalizeUrl,
    detectDuplicates: detectDuplicates
  };
});
