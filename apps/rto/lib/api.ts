// ponytail: RTO dashboard calls the API directly. Set API_URL in the env if not localhost.
function apiUrl() {
  return process.env.API_URL || 'http://localhost:3000/api';
}

export async function fetchRto(token: string, path: string) {
  const res = await fetch(`${apiUrl()}${path}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) return [];
  return res.json();
}
