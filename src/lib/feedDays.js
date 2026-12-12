export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function dayLabel(ts, now = Date.now()) {
  const d = new Date(ts);
  const short = (x) => x.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (dayKey(ts) === dayKey(now)) return `Today — ${short(d)}`;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(ts) === dayKey(yesterday.getTime())) return `Yesterday — ${short(d)}`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** Group newest-first posts under local day labels, preserving order. */
export function groupPostsByDay(posts, now = Date.now()) {
  const groups = [];
  const byKey = new Map();
  for (const post of posts || []) {
    const ts = Number(post?.createdAt) || now;
    const key = dayKey(ts);
    let group = byKey.get(key);
    if (!group) {
      group = { key, label: dayLabel(ts, now), posts: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.posts.push(post);
  }
  return groups;
}
