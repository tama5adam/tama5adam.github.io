export function cleanScientificName(value) {
  let name = String(value || '').trim();
  name = name.replace(/\s*\([^)]*\b\d{4}[^)]*\)\s*$/, '').trim();
  name = name.replace(/\s+[A-Z][A-Za-z.\-]*(?:\s+[A-Z][A-Za-z.\-]*)?,?\s+\d{4}\s*$/, '').trim();
  name = name.replace(/\s+[A-Z][A-Za-z.\-]+\s+\d{4}\s*$/, '').trim();
  return name;
}

export function speciesPresentation(species, imageEntry) {
  const scientific = cleanScientificName(species?.scientific || species?.scientific_name || species?.name);
  const common = imageEntry?.common_name || species?.common || scientific;
  return { common, scientific };
}

export function matchesSpeciesSearch(species, imageEntry, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const { common, scientific } = speciesPresentation(species, imageEntry);
  return common.toLowerCase().includes(q) || scientific.toLowerCase().includes(q);
}