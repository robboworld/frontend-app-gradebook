/**
 * Copyright (C) 2026 Robbo <https://robbo.ru>
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Part of the Robbo Open edX MFE overrides. See NOTICE at repository root.
 *
 * «Студия» pill on a course page: the same section of the course in Studio. Same rules as
 * `lms/djangoapps/courseware/robbo_platform_switch.py` (openedx-platform) — keep in sync;
 * the same file in every frontend-app-*\/src/robbo-layout.
 */
import React from 'react';

const COURSE_KEY_RE = /course-v1:[^/?#+]+\+[^/?#+]+\+[^/?#+]+/;
const BLOCK_KEY_RE = /block-v1:([^/?#+]+)\+([^/?#+]+)\+([^/?#+]+)\+type@[^/?#+]+\+block@[^/?#]+/g;

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value || '');
  } catch (e) {
    return value || '';
  }
};

// Keys keep `:`, `+` and `@` in paths, as Open edX writes them.
const encodeKey = (key) => encodeURIComponent(key).replace(/%3A/g, ':').replace(/%2B/g, '+').replace(/%40/g, '@');

const join = (root, path) => `${String(root || '').replace(/\/$/, '')}${path}`;

export const courseKeyOfBlock = (blockKey) => {
  const match = new RegExp(`^${BLOCK_KEY_RE.source}$`).exec(blockKey || '');
  return match ? `course-v1:${match[1]}+${match[2]}+${match[3]}` : null;
};

/** `[courseKey, blocks of that course in path order]`, or `[null, []]` off a course. */
const courseContext = (rawPath, search) => {
  const path = safeDecode(rawPath);
  let blocks = Array.from(path.matchAll(BLOCK_KEY_RE), (m) => m[0]);
  let courseKey = (COURSE_KEY_RE.exec(path) || [])[0] || null;
  if (!courseKey && blocks.length) {
    courseKey = courseKeyOfBlock(blocks[0]);
  }
  // ORA grading: `?ora_location=block-v1:…`; `+` stays `+` (keys carry it unencoded).
  String(search || '').replace(/^\?/, '').split('&').forEach((part) => {
    if (courseKey) {
      return;
    }
    const value = safeDecode(part.split('=').slice(1).join('='));
    courseKey = (COURSE_KEY_RE.exec(value) || [])[0] || courseKeyOfBlock(value);
  });
  if (courseKey) {
    blocks = blocks.filter((b) => courseKeyOfBlock(b) === courseKey);
  }
  return [courseKey, blocks];
};

/**
 * Studio page for the course section open here, or `null` when the page is not about a course.
 * Studio's own (legacy) URLs: they redirect to the authoring MFE where it is on.
 */
export const studioUrlForLmsPath = (rawPath, search, studioRoot) => {
  if (!studioRoot) {
    return null;
  }
  const [courseKey, blocks] = courseContext(rawPath, search);
  if (!courseKey) {
    return null;
  }
  const path = safeDecode(rawPath);
  const key = encodeKey(courseKey);
  // Learning MFE `/course/<course>/<sequence>/<unit>` and LMS `jump_to/<block>`.
  if (blocks.length >= 2) {
    return join(studioRoot, `/container/${encodeKey(blocks[blocks.length - 1])}`);
  }
  if (blocks.length) {
    return join(studioRoot, `/course/${key}?show=${encodeURIComponent(blocks[blocks.length - 1])}`);
  }
  if (/\/(progress|gradebook)(\/|$)/.test(path)) {
    return join(studioRoot, `/settings/grading/${key}`);
  }
  if (/\/(dates|about)\/?$/.test(path)) {
    return join(studioRoot, `/settings/details/${key}`);
  }
  return join(studioRoot, `/course/${key}`);
};

const LOCATION_EVENT = 'robbo:locationchange';

/** SPA navigations (`history.pushState`) do not fire `popstate`: announce them once per page. */
const watchHistory = () => {
  if (typeof window === 'undefined' || window.robboHistoryWatched) {
    return;
  }
  window.robboHistoryWatched = true;
  ['pushState', 'replaceState'].forEach((method) => {
    const original = window.history[method];
    window.history[method] = function robboHistory(...args) {
      const result = original.apply(this, args);
      window.dispatchEvent(new Event(LOCATION_EVENT));
      return result;
    };
  });
};

/** Current `pathname` + `search`, re-rendered on every navigation inside the MFE. */
export const useRobboLocation = () => {
  const read = () => (typeof window === 'undefined' ? '' : `${window.location.pathname}${window.location.search}`);
  const [location, setLocation] = React.useState(read);
  React.useEffect(() => {
    watchHistory();
    const onChange = () => setLocation(read());
    window.addEventListener('popstate', onChange);
    window.addEventListener(LOCATION_EVENT, onChange);
    return () => {
      window.removeEventListener('popstate', onChange);
      window.removeEventListener(LOCATION_EVENT, onChange);
    };
  }, []);
  return location;
};

/** Studio URL for this page's course section (`null` off a course), kept current across SPA navigation. */
export const useStudioCourseUrl = (studioRoot) => {
  const location = useRobboLocation();
  return React.useMemo(() => {
    const queryAt = location.indexOf('?');
    const path = queryAt < 0 ? location : location.slice(0, queryAt);
    const search = queryAt < 0 ? '' : location.slice(queryAt);
    return studioUrlForLmsPath(path, search, studioRoot);
  }, [location, studioRoot]);
};
