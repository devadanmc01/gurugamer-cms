const IGDB_TIMEOUT_MS = 5000;

let accessToken: string | null = null;
let tokenExpirationTime: number | null = null;

/**
 * Obtiene un Access Token de Twitch OAuth2 (Client Credentials Flow).
 * Almacena en memoria el token y renueva antes de que expire.
 */
export async function getIGDBAccessToken(): Promise<string> {
  const clientId = process.env.IGDB_CLIENT_ID;
  const clientSecret = process.env.IGDB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('IGDB_CLIENT_ID or IGDB_CLIENT_SECRET is missing in environment variables.');
  }

  const now = Date.now();

  if (accessToken && tokenExpirationTime && now < tokenExpirationTime) {
    return accessToken;
  }

  const tokenUrl = `https://id.twitch.tv/oauth2/token?client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`;

  const response = await fetch(tokenUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(IGDB_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to fetch Twitch Access Token: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  accessToken = data.access_token;
  // Margen de seguridad de 60 segundos antes de expiración
  tokenExpirationTime = now + (data.expires_in - 60) * 1000;

  return accessToken!;
}

/**
 * Ejecuta una consulta a cualquier endpoint de IGDB v4 usando lenguaje APICALYPSE.
 * @param endpoint Ej: 'games', 'platforms', 'genres', 'covers'
 * @param body Consulta APICALYPSE (ej: 'fields name, cover.url; search "Zelda"; limit 10;')
 */
export async function queryIGDB(endpoint: string, body: string): Promise<any> {
  const token = await getIGDBAccessToken();
  const clientId = process.env.IGDB_CLIENT_ID!;

  const url = `https://api.igdb.com/v4/${endpoint}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Client-ID': clientId,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'text/plain',
    },
    body,
    signal: AbortSignal.timeout(IGDB_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`IGDB API Error (${endpoint}): ${response.status} ${errorText}`);
  }

  return await response.json();
}
