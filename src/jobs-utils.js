function timestampMillis(value) {
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function toJob(id, data, now = Date.now()) {
  const createdAt = timestampMillis(data.created_at);
  return {
    id,
    company: data.company,
    title: data.title,
    category: data.category,
    type: data.type,
    location: data.location,
    min: data.min_pay,
    max: data.max_pay,
    email: data.email,
    phone: data.phone,
    desc: data.description,
    resp: Array.isArray(data.responsibilities) ? data.responsibilities : [],
    req: Array.isArray(data.requirements) ? data.requirements : [],
    days: Math.max(0, Math.floor((now - createdAt) / 86400000))
  };
}

function filterJobs(docs, { category, type, q, sort }, now = Date.now()) {
  const terms = String(q || '').slice(0, 100).trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const matches = docs.filter((doc) => {
    const data = doc.data();
    if (category && data.category !== category) return false;
    if (type && data.type !== type) return false;
    const searchable = [data.title, data.company, data.location, data.category, data.description]
      .filter(Boolean).join(' ').toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });

  matches.sort((a, b) => {
    const aData = a.data(), bData = b.data();
    const primary = sort === 'pay'
      ? Number(bData.max_pay) - Number(aData.max_pay)
      : timestampMillis(bData.created_at) - timestampMillis(aData.created_at);
    return primary || b.id.localeCompare(a.id);
  });

  return matches.slice(0, 200).map((doc) => toJob(doc.id, doc.data(), now));
}

module.exports = { filterJobs, toJob };
