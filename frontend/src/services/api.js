const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({ message: 'Respuesta no válida del servidor' }));
  if (!response.ok) throw new Error(payload.message || 'Error en la solicitud');
  return payload.data;
}
