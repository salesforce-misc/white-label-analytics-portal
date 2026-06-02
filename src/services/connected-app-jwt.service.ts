import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

/**
 * Service for generating HS256-signed JWTs for Tableau Embedding using Connected App credentials
 *
 * Connected Apps (Direct Trust) use symmetric HS256 signing with a shared secret.
 * This is different from UAT JWTs which use asymmetric RS256 signing.
 *
 * JWT Structure for Tableau Embedding:
 * - Header: { kid: secretId, iss: clientId, alg: "HS256" }
 * - Claims: { sub: userEmail, aud: "tableau", iss: clientId, exp, jti, scp: [...] }
 *
 * Reference: https://help.tableau.com/current/online/en-us/connected_apps_direct.htm
 */
export class ConnectedAppJWTService {
  /**
   * Generate HS256-signed JWT for Tableau embedding using Connected App credentials
   *
   * @param userEmail - User's email address (sub claim)
   * @param clientId - Connected App Client ID (iss claim in header and payload)
   * @param secretId - Connected App Secret ID (kid header)
   * @param secretValue - Connected App Secret Value (for HS256 signing)
   * @param scopes - Optional scopes (default: views embed + embed_authoring)
   * @returns JWT token string
   */
  static generateEmbeddingJWT(
    userEmail: string,
    clientId: string,
    secretId: string,
    secretValue: string,
    scopes: string[] = ['tableau:views:embed', 'tableau:views:embed_authoring']
  ): string {
    console.log('🔐 Generating Connected App JWT for Tableau Embedding');
    console.log('   User:', userEmail);
    console.log('   Client ID:', clientId);
    console.log('   Secret ID:', secretId);
    console.log('   Scopes:', scopes);

    const now = Math.floor(Date.now() / 1000);

    // Build JWT payload following Tableau Connected App specification
    const payload = {
      iss: clientId,          // Issuer: Connected App Client ID
      sub: userEmail,         // Subject: User's email address
      aud: 'tableau',         // Audience: Must be "tableau"
      exp: now + (10 * 60),   // Expiration: 10 minutes (Tableau maximum)
      jti: randomUUID(),      // JWT ID: Unique identifier (case sensitive)
      scp: scopes             // Scopes: MUST use "scp" not "scope" for embedding
    };

    console.log('📋 JWT Payload:', {
      ...payload,
      exp: `${payload.exp} (${new Date(payload.exp * 1000).toISOString()})`
    });
    console.log('🔑 SCOPES IN TOKEN:', scopes);
    console.log('   Total scopes:', scopes.length);
    scopes.forEach((scope, idx) => {
      console.log(`   ${idx + 1}. ${scope}`);
    });

    // Sign JWT with HS256 algorithm using the Connected App Secret Value
    const token = jwt.sign(payload, secretValue, {
      algorithm: 'HS256',
      header: {
        kid: secretId,        // Key ID: Connected App Secret ID
        iss: clientId,        // Issuer in header: Connected App Client ID
        alg: 'HS256'          // Algorithm: Only HS256 is supported by Tableau
      }
    });

    console.log('✅ Connected App JWT generated successfully');
    console.log('   Token length:', token.length);
    console.log('   Token preview:', token.substring(0, 50) + '...');
    console.log('⚠️  IMPORTANT: If you get 401 error, check that your Tableau Connected App');
    console.log('   is configured with ALL of the scopes listed above!');

    return token;
  }

  /**
   * Validate that Connected App credentials are properly formatted
   *
   * @param clientId - Connected App Client ID (UUID format expected)
   * @param secretId - Connected App Secret ID (UUID format expected)
   * @param secretValue - Connected App Secret Value (base64 or hex format)
   * @returns Validation result with error message if invalid
   */
  static validateCredentials(
    clientId: string,
    secretId: string,
    secretValue: string
  ): { valid: boolean; error?: string } {
    // Validate Client ID (should be a UUID)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!clientId || !uuidRegex.test(clientId)) {
      return {
        valid: false,
        error: 'Client ID must be a valid UUID (e.g., 12345678-1234-1234-1234-123456789abc)'
      };
    }

    // Validate Secret ID (should be a UUID)
    if (!secretId || !uuidRegex.test(secretId)) {
      return {
        valid: false,
        error: 'Secret ID must be a valid UUID (e.g., 12345678-1234-1234-1234-123456789abc)'
      };
    }

    // Validate Secret Value (should not be empty, typically base64 or hex)
    if (!secretValue || secretValue.length < 10) {
      return {
        valid: false,
        error: 'Secret Value must be provided and should be at least 10 characters long'
      };
    }

    return { valid: true };
  }

  /**
   * Generate embedding JWT from comma-separated credential strings
   * This is used when retrieving credentials from database storage
   *
   * @param userEmail - User's email address
   * @param siteName - Tableau site name (used to match credentials)
   * @param siteNames - Comma-separated site names (from database)
   * @param clientIds - Comma-separated client IDs (from database)
   * @param secretIds - Comma-separated secret IDs (from database)
   * @param secretValues - Comma-separated secret values (from database)
   * @returns JWT token string or throws error if site not found or credentials invalid
   */
  static generateEmbeddingJWTForSite(
    userEmail: string,
    siteName: string,
    siteNames: string,
    clientIds: string,
    secretIds: string,
    secretValues: string
  ): string {
    console.log('🔍 Looking up Connected App credentials for site:', siteName);

    // Parse comma-separated values
    const sites = siteNames.split(',').map(s => s.trim());
    const clients = clientIds.split(',').map(s => s.trim());
    const secrets = secretIds.split(',').map(s => s.trim());
    const values = secretValues.split(',').map(s => s.trim());

    console.log('📋 Available sites:', sites);

    // Find the index of the requested site
    const siteIndex = sites.findIndex(site => site === siteName);

    if (siteIndex === -1) {
      throw new Error(`Site "${siteName}" not found in UAT configuration. Available sites: ${sites.join(', ')}`);
    }

    // Get credentials for the matched site
    const clientId = clients[siteIndex];
    const secretId = secrets[siteIndex];
    const secretValue = values[siteIndex];

    console.log('✅ Found credentials for site at index:', siteIndex);

    // Validate credentials
    const validation = this.validateCredentials(clientId, secretId, secretValue);
    if (!validation.valid) {
      throw new Error(`Invalid Connected App credentials for site "${siteName}": ${validation.error}`);
    }

    // Generate JWT
    return this.generateEmbeddingJWT(userEmail, clientId, secretId, secretValue);
  }
}
