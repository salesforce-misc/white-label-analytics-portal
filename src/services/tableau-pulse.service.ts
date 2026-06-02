import axios from 'axios';
import { UATJWTService } from './uat-jwt.service';
import { UATConfigService } from './uat-config.service';

interface TableauRestSession {
  token: string;
  siteId: string;
  userId: string;
  expiresAt: number;
}

interface PulseDefinition {
  metadata: {
    id: string;
    name: string;
    description?: string;
    created_at?: string;
    definition_version?: string;
  };
  metrics: Array<{
    id: string;
    definition_id: string;
    is_followed: boolean;
    specification: any;
  }>;
  specification: {
    basic_specification?: {
      measure?: {
        field: string;
        aggregation: string;
      };
      time_dimension?: {
        field: string;
      };
    };
  };
  representation_options?: {
    sentiment_type?: string;
    number_units?: {
      singular_noun?: string;
      plural_noun?: string;
    };
  };
}

interface PulseSubscription {
  id: string;
  metric_id: string;
  follower: {
    user_id: string;
  };
  created_at?: string;
}

export class TableauPulseService {
  private static sessions: Map<string, TableauRestSession> = new Map();
  private static readonly API_VERSION = '3.27';

  // Get pod name for a specific site (uses per-user UAT config if userId provided)
  private static async getPodNameForSite(siteName: string, userId?: number): Promise<string | null> {
    try {
      // Get user-specific or active UAT config
      const config = userId
        ? await UATConfigService.getConfigForUser(userId)
        : await UATConfigService.getActiveConfig();

      if (!config) {
        console.log('⚠️  No UAT configuration found');
        return null;
      }

      const siteNames = config.site_name ? config.site_name.split(',') : [];
      const podNames = config.pod_name ? config.pod_name.split(',') : [];

      // Find the index of the site
      const siteIndex = siteNames.findIndex((s: string) => s.trim() === siteName.trim());

      if (siteIndex === -1) {
        console.log(`⚠️  Site ${siteName} not found in UAT configuration`);
        return null;
      }

      const podName = podNames[siteIndex]?.trim() || null;
      console.log(`✅ Found pod name for site ${siteName}: ${podName}${userId ? ` (user ${userId})` : ' (active config)'}`);
      return podName;
    } catch (error: any) {
      console.error('❌ Failed to get pod name:', error.message);
      return null;
    }
  }

  // Construct base URL for a site
  private static getBaseUrl(podName: string): string {
    return `https://${podName}.online.tableau.com`;
  }

  // Sign in to Tableau REST API using UAT JWT (uses per-user UAT config if userId provided)
  private static async signInWithUAT(email: string, siteName: string, userId?: number): Promise<TableauRestSession> {
    const podName = await this.getPodNameForSite(siteName, userId);
    if (!podName) {
      throw new Error(`No pod name found for site: ${siteName}`);
    }

    try {
      console.log('🔑 Signing in to Tableau REST API for Pulse...');
      console.log('   Email:', email);
      console.log('   Site:', siteName);
      console.log('   Pod:', podName);
      if (userId) {
        console.log('   User ID:', userId, '(using per-user UAT config)');
      }

      // Generate UAT JWT for Tableau REST API (uses portal user's email as username)
      const uatJWT = await UATJWTService.generateUATJWTForTableau(email, userId);

      const baseUrl = this.getBaseUrl(podName);
      const signInUrl = `${baseUrl}/api/${this.API_VERSION}/auth/signin`;

      console.log('📡 POST', signInUrl);

      // Sign in using UAT JWT
      const response = await axios.post(
        signInUrl,
        {
          credentials: {
            jwt: uatJWT,
            isUat: true,  // Required for UAT authentication
            site: {
              contentUrl: siteName,
            },
          },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        }
      );

      const token = response.data.credentials.token;
      const siteId = response.data.credentials.site.id;
      const tableauUserId = response.data.credentials.user.id;
      const expiresAt = Date.now() + 4 * 60 * 60 * 1000; // 4 hours

      console.log('✅ Signed in to Tableau REST API for Pulse');
      console.log('   Site ID:', siteId);
      console.log('   Tableau User ID:', tableauUserId);

      const session: TableauRestSession = {
        token,
        siteId,
        userId: tableauUserId,
        expiresAt,
      };

      // Cache session with site-specific key (including userId for per-user configs)
      const sessionKey = `pulse:${email}:${siteName}${userId ? `:${userId}` : ''}`;
      this.sessions.set(sessionKey, session);

      return session;
    } catch (error: any) {
      console.error('❌ Tableau REST API sign-in failed:', error.response?.data || error.message);

      if (error.response?.status === 401) {
        throw new Error('Tableau REST API authentication failed. Invalid UAT or permissions.');
      }

      throw new Error(
        `Tableau REST API sign-in failed: ${error.response?.data?.error?.summary || error.message}`
      );
    }
  }

  // Get or create session (uses per-user UAT config if userId provided)
  private static async getSession(email: string, siteName: string, userId?: number): Promise<TableauRestSession> {
    const sessionKey = `pulse:${email}:${siteName}${userId ? `:${userId}` : ''}`;
    const cachedSession = this.sessions.get(sessionKey);

    // Check if cached session is still valid (with 5-minute buffer)
    if (cachedSession && Date.now() < cachedSession.expiresAt - 300000) {
      console.log('✅ Using cached Tableau REST API session for Pulse');
      return cachedSession;
    }

    // Renew session
    console.log('🔄 Renewing Tableau REST API session for Pulse...');
    return await this.signInWithUAT(email, siteName, userId);
  }

  // Get pulse metric definitions (uses per-user UAT config if userId provided)
  static async getDefinitions(email: string, siteName: string, userId?: number): Promise<PulseDefinition[]> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      let allDefinitions: PulseDefinition[] = [];
      let pageToken: string | null = null;
      let pageNumber = 1;

      // Fetch all pages
      do {
        const definitionsUrl = pageToken
          ? `${baseUrl}/api/-/pulse/definitions?pageToken=${encodeURIComponent(pageToken)}`
          : `${baseUrl}/api/-/pulse/definitions`;

        console.log(`📡 Tableau Pulse API Request (Page ${pageNumber}):`);
        console.log('   Method: GET');
        console.log('   URL:', definitionsUrl);
        console.log('   Headers:', { 'X-Tableau-Auth': '***', 'Accept': 'application/json' });

        const response = await axios.get(definitionsUrl, {
          headers: {
            'X-Tableau-Auth': session.token,
            'Accept': 'application/json',
          },
        });

        console.log(`📡 Tableau Pulse API Response (Page ${pageNumber}):`);
        console.log('   Status:', response.status, response.statusText);
        console.log('   Response Keys:', Object.keys(response.data));
        console.log('   Total Available:', response.data.total_available);
        console.log('   Offset:', response.data.offset);
        console.log('   Next Page Token:', response.data.next_page_token || 'none');

        const definitions = response.data.definitions || [];
        const nextPageToken = response.data.next_page_token;
        const totalAvailable = response.data.total_available;

        console.log(`✅ Found ${definitions.length} pulse definitions on page ${pageNumber}`);
        console.log(`   Total available: ${totalAvailable}, Has next page: ${!!nextPageToken}`);

        allDefinitions = allDefinitions.concat(definitions);
        pageToken = nextPageToken || null;
        pageNumber++;
      } while (pageToken);

      console.log(`✅ Fetched all ${allDefinitions.length} pulse definitions for ${email} on site ${siteName}`);

      // Fetch metrics for each definition if metrics array is empty
      for (const definition of allDefinitions) {
        if ((!definition.metrics || definition.metrics.length === 0) && definition.total_metrics && parseInt(definition.total_metrics) > 0) {
          console.log(`🔍 Fetching metrics for definition ${definition.metadata.id} (total: ${definition.total_metrics})`);
          const response = await this.getMetricsForDefinition(email, siteName, definition.metadata.id, userId);
          definition.metrics = response.metrics;
        }
      }

      // Log first definition structure for debugging
      if (allDefinitions.length > 0) {
        console.log('📋 First Pulse Definition Structure (after fetching metrics):');
        console.log('   Keys:', Object.keys(allDefinitions[0]));
        console.log('   Metadata:', allDefinitions[0].metadata ? Object.keys(allDefinitions[0].metadata) : 'none');
        console.log('   Metrics Count:', allDefinitions[0].metrics ? allDefinitions[0].metrics.length : 0);
        console.log('   Total Metrics:', allDefinitions[0].total_metrics);
        console.log('   Specification:', allDefinitions[0].specification ? Object.keys(allDefinitions[0].specification) : 'none');

        // Log metrics array details if present
        if (allDefinitions[0].metrics && allDefinitions[0].metrics.length > 0) {
          console.log('   First Metric ID:', allDefinitions[0].metrics[0].id);
          console.log('   First Metric:', JSON.stringify(allDefinitions[0].metrics[0], null, 2));
        }

        console.log('   Full Definition:', JSON.stringify(allDefinitions[0], null, 2));
      }

      return allDefinitions;
    } catch (error: any) {
      console.error('❌ Failed to fetch pulse definitions:', error.response?.data || error.message);

      if (error.response?.status === 401) {
        // Clear cached session and retry once
        const sessionKey = `pulse:${email}:${siteName}${userId ? `:${userId}` : ''}`;
        this.sessions.delete(sessionKey);
      }

      return [];
    }
  }

  // Get metrics for a specific definition (uses per-user UAT config if userId provided)
  static async getMetricsForDefinition(
    email: string,
    siteName: string,
    definitionId: string,
    userId?: number,
    pageSize?: string,
    pageToken?: string
  ): Promise<any> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);

      // Build URL with query parameters
      let metricsUrl = `${baseUrl}/api/-/pulse/definitions/${definitionId}/metrics`;
      const queryParams: string[] = [];

      if (pageSize) {
        queryParams.push(`pageSize=${encodeURIComponent(pageSize)}`);
      }

      if (pageToken) {
        queryParams.push(`pageToken=${encodeURIComponent(pageToken)}`);
      }

      if (queryParams.length > 0) {
        metricsUrl += '?' + queryParams.join('&');
      }

      console.log('📡 Tableau Pulse API Request:');
      console.log('   Method: GET');
      console.log('   URL:', metricsUrl);

      const response = await axios.get(metricsUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
          'Accept': 'application/json',
        },
      });

      const metrics = response.data.metrics || [];
      const nextPageToken = response.data.next_page_token;
      const totalAvailable = response.data.total_available;
      const offset = response.data.offset;

      console.log(`✅ Found ${metrics.length} metrics for definition ${definitionId}`);
      console.log(`   Total available: ${totalAvailable}, Offset: ${offset}`);
      console.log(`   Next page token: ${nextPageToken || 'none'}`);

      if (metrics.length > 0) {
        console.log('   First Metric Details:', JSON.stringify(metrics[0], null, 2));
      }

      // Return full response with pagination metadata
      return {
        metrics,
        next_page_token: nextPageToken,
        total_available: totalAvailable,
        offset
      };
    } catch (error: any) {
      console.error('❌ Failed to fetch metrics for definition:', error.response?.data || error.message);
      return {
        metrics: [],
        next_page_token: null,
        total_available: 0,
        offset: 0
      };
    }
  }

  // Get a specific metric by ID (uses per-user UAT config if userId provided)
  static async getMetric(email: string, siteName: string, metricId: string, userId?: number): Promise<any | null> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      const metricUrl = `${baseUrl}/api/-/pulse/metrics/${metricId}`;

      console.log('📡 Tableau Pulse API Request:');
      console.log('   Method: GET');
      console.log('   URL:', metricUrl);

      const response = await axios.get(metricUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
          'Accept': 'application/json',
        },
      });

      console.log(`✅ Retrieved metric ${metricId}`);
      return response.data;
    } catch (error: any) {
      console.error(`❌ Failed to fetch metric ${metricId}:`, error.response?.data || error.message);
      return null;
    }
  }

  // Get user's pulse subscriptions (uses per-user UAT config if userId provided)
  static async getSubscriptions(email: string, siteName: string, userId?: number): Promise<PulseSubscription[]> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);

      // Build URL with user_id query parameter (Tableau user LUID)
      const subscriptionsUrl = `${baseUrl}/api/-/pulse/subscriptions?user_id=${encodeURIComponent(session.userId)}`;

      console.log('📡 Tableau Pulse API Request:');
      console.log('   Method: GET');
      console.log('   URL:', subscriptionsUrl);
      console.log('   User ID (LUID):', session.userId);

      const response = await axios.get(subscriptionsUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
          'Accept': 'application/json',
        },
      });

      const subscriptions = response.data.subscriptions || [];
      console.log(`✅ Found ${subscriptions.length} pulse subscriptions for ${email} on site ${siteName}`);

      // Log first subscription structure for debugging
      if (subscriptions.length > 0) {
        console.log('   First subscription structure:', JSON.stringify(subscriptions[0], null, 2));
      }

      return subscriptions;
    } catch (error: any) {
      console.error('❌ Failed to fetch pulse subscriptions:', error.response?.data || error.message);
      return [];
    }
  }

  // Create pulse subscription (uses per-user UAT config if userId provided)
  static async createSubscription(
    email: string,
    siteName: string,
    metricId: string,
    userId?: number
  ): Promise<{ subscriptionId: string } | null> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      const subscriptionsUrl = `${baseUrl}/api/-/pulse/subscriptions`;

      console.log('📡 Tableau Pulse API Request:');
      console.log('   Method: POST');
      console.log('   URL:', subscriptionsUrl);
      console.log('   Body:', { follower: { user_id: session.userId }, metric_id: metricId });

      const response = await axios.post(
        subscriptionsUrl,
        {
          follower: {
            user_id: session.userId,
          },
          metric_id: metricId,
        },
        {
          headers: {
            'X-Tableau-Auth': session.token,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        }
      );

      const subscriptionId = response.data.id || response.data.subscription?.id;
      console.log(`✅ Created pulse subscription: ${subscriptionId}`);

      return { subscriptionId };
    } catch (error: any) {
      console.error('❌ Failed to create pulse subscription:', error.response?.data || error.message);
      return null;
    }
  }

  // Delete pulse subscription (uses per-user UAT config if userId provided)
  static async deleteSubscription(
    email: string,
    siteName: string,
    subscriptionId: string,
    userId?: number
  ): Promise<boolean> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      const subscriptionUrl = `${baseUrl}/api/-/pulse/subscriptions/${subscriptionId}`;

      console.log('📡 Tableau Pulse API Request:');
      console.log('   Method: DELETE');
      console.log('   URL:', subscriptionUrl);

      await axios.delete(subscriptionUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
        },
      });

      console.log(`✅ Deleted pulse subscription: ${subscriptionId}`);
      return true;
    } catch (error: any) {
      console.error('❌ Failed to delete pulse subscription:', error.response?.data || error.message);
      return false;
    }
  }

  // Get a single pulse definition by ID (uses per-user UAT config if userId provided)
  static async getDefinition(
    email: string,
    siteName: string,
    definitionId: string,
    userId?: number
  ): Promise<any | null> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      const definitionUrl = `${baseUrl}/api/-/pulse/definitions/${definitionId}`;

      console.log('📡 Tableau Pulse API Request:');
      console.log('   Method: GET');
      console.log('   URL:', definitionUrl);

      const response = await axios.get(definitionUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
          'Accept': 'application/json',
        },
      });

      console.log(`✅ Retrieved definition ${definitionId}`);
      return response.data;
    } catch (error: any) {
      console.error(`❌ Failed to fetch definition ${definitionId}:`, error.response?.data || error.message);
      return null;
    }
  }

  // Get pulse insights for a metric (uses per-user UAT config if userId provided)
  static async getInsights(
    email: string,
    siteName: string,
    definitionId: string,
    metricId: string,
    definitionName: string,
    metricDescription?: string,
    definition?: any,
    userId?: number
  ): Promise<any | null> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      // Fetch the metric to get its full specification
      console.log('🔍 Fetching metric details for insights...');
      const metricResponse = await this.getMetric(email, siteName, metricId, userId);

      if (!metricResponse || !metricResponse.metric) {
        throw new Error(`Failed to fetch metric ${metricId} for insights`);
      }

      const metric = metricResponse.metric;
      console.log('✅ Metric fetched for insights');
      console.log('   Metric specification:', JSON.stringify(metric.specification, null, 2));

      const baseUrl = this.getBaseUrl(podName);
      const insightsUrl = `${baseUrl}/api/-/pulse/insights/exploration`;

      // Use just the definition name to match working Postman format
      const metricName = definitionName;

      // Extract options from definition, using defaults if not present
      const representationOptions = definition?.representation_options || {
        sentiment_type: 'neutral',
      };

      // Extract extension_options from definition - keep only necessary fields
      let extensionOptions = definition?.extension_options;
      if (extensionOptions) {
        extensionOptions = {
          allowed_dimensions: extensionOptions.allowed_dimensions || [],
          allowed_granularities: extensionOptions.allowed_granularities || [],
          offset_from_today: extensionOptions.offset_from_today ?? 0,
        };
      }

      // Extract definition specification (basic_specification, abstract_query_specification, or viz_state_specification)
      const definitionSpec = definition?.specification || {};

      console.log('   📋 Using representation_options:', JSON.stringify(representationOptions, null, 2));
      console.log('   📋 Using extension_options:', JSON.stringify(extensionOptions, null, 2));
      console.log('   📋 Using definition specification:', JSON.stringify(definitionSpec, null, 2));

      // Clean up metric_specification to remove comparison_period_override
      const metricSpec = metric.specification || { filters: [] };
      if (metricSpec.comparison && metricSpec.comparison.comparison_period_override !== undefined) {
        const { comparison_period_override, ...cleanComparison } = metricSpec.comparison;
        metricSpec.comparison = cleanComparison;
      }

      // Clean up representation_options to match working format
      const cleanRepOptions: any = {
        type: representationOptions.type,
        number_units: representationOptions.number_units || { singular_noun: '', plural_noun: '' },
        sentiment_type: representationOptions.sentiment_type,
        row_level_id_field: {
          identifier_col: representationOptions.row_level_id_field?.identifier_col || ''
        },
        row_level_entity_names: representationOptions.row_level_entity_names || {
          entity_name_singular: '',
          entity_name_plural: ''
        },
        row_level_name_field: {
          name_col: representationOptions.row_level_name_field?.name_col || ''
        },
        currency_code: representationOptions.currency_code,
      };

      // Build the complex request body for Pulse Insights API matching working format
      const requestBody: any = {
        bundle_request: {
          version: 1,
          options: {
            output_format: 'OUTPUT_FORMAT_HTML',
            time_zone: 'UTC',
            language: 'LANGUAGE_EN_US',
            locale: 'LOCALE_EN_SG',
          },
          input: {
            metadata: {
              name: metricName,
              metric_id: metricId,
              definition_id: definitionId,
            },
            metric: {
              // Definition specification
              definition: definitionSpec,
              // Metric specification (from the metric)
              metric_specification: metricSpec,
              // Extension options (from definition)
              extension_options: extensionOptions,
              // Representation options (from definition)
              representation_options: cleanRepOptions,
              // Insights options - use empty settings array to let Tableau generate all available insights
              insights_options: {
                settings: []
              },
            },
          },
        },
      };

      console.log('📡 Tableau Pulse Insights API Request:');
      console.log('   Method: POST');
      console.log('   URL:', insightsUrl);
      console.log('   Definition ID:', definitionId);
      console.log('   Metric ID:', metricId);
      console.log('   Metric Name:', metricName);
      console.log('   Request Body:', JSON.stringify(requestBody, null, 2));

      const response = await axios.post(insightsUrl, requestBody, {
        headers: {
          'X-Tableau-Auth': session.token,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      });

      console.log('✅ Retrieved pulse insights for metric:', metricId);
      console.log('   Insight groups:', response.data.bundle_response?.result?.insight_groups?.length || 0);

      // Debug: Log insight structure to detect duplicates from API
      if (response.data?.bundle_response?.result?.insight_groups) {
        const groups = response.data.bundle_response.result.insight_groups;
        console.log('📊 API Response - Insight Groups Structure:');
        groups.forEach((group: any, idx: number) => {
          console.log(`\n  Group ${idx + 1}: ${group.name || 'Unnamed'}`);
          console.log(`  Insights count: ${group.insights?.length || 0}`);
          if (group.insights) {
            group.insights.forEach((insight: any, insightIdx: number) => {
              const insightData = insight.result || insight;
              console.log(`    ${insightIdx + 1}. Question: "${insightData.question || 'No question'}"`);
            });
          }
        });
      }

      return response.data;
    } catch (error: any) {
      console.error('❌ Failed to fetch pulse insights:');
      console.error('   Status:', error.response?.status);
      console.error('   Status Text:', error.response?.statusText);
      console.error('   Error Data:', JSON.stringify(error.response?.data, null, 2));
      console.error('   Error Message:', error.message);

      // If there's a detailed error structure, log it
      if (error.response?.data) {
        console.error('   Full Error Response:', error.response.data);
      }

      return null;
    }
  }

  // Clear all cached sessions
  static clearAllSessions(): void {
    this.sessions.clear();
    console.log('🔄 Cleared all Tableau Pulse API sessions');
  }
}
