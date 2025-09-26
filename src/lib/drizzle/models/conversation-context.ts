/**
 * T029: Conversation Context model for session management
 *
 * Purpose: Maintains session state and references to relevant knowledge for continuous learning
 * Constitutional Compliance: Mind vs Record Separation, Streaming UX
 *
 * Author: AI Agent
 * Date: 2025-09-26
 */

import { sql } from "drizzle-orm";
import {
  boolean,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { z } from "zod";

// Constants
const DEFAULT_INACTIVE_MINUTES = 30;

const SECONDS = 60;
const MILLISECONDS = 1000;
const MILLISECONDS_PER_MINUTE = SECONDS * MILLISECONDS;

/**
 * Chat message schema for conversation history
 *
 * @description Defines the structure of individual messages within a conversation context.
 * Each message contains role-based content, metadata, and tool invocations for comprehensive
 * conversation tracking and AI interaction logging.
 *
 * @example
 * ```typescript
 * const message: ChatMessage = {
 *   role: "user",
 *   content: "What is the capital of France?",
 *   metadata: { source: "web_chat" },
 *   toolInvocations: []
 * };
 * ```
 *
 * @see {@link https://zod.dev/ | Zod Documentation} for schema validation details
 */
export const ChatMessageSchema = z.object({
  id: z.string().optional(),
  role: z.enum(["user", "assistant", "system", "tool"]),
  content: z.string().min(1, "Message content cannot be empty"),
  timestamp: z.date().default(() => new Date()),
  metadata: z
    .record(z.unknown())
    .optional()
    .describe("Additional message metadata"),
  toolInvocations: z
    .array(
      z.object({
        toolCallId: z.string(),
        toolName: z.string(),
        args: z.record(z.unknown()),
        result: z.unknown().optional(),
      })
    )
    .optional()
    .describe("Tool invocations in this message"),
});

export type ChatMessage = z.infer<typeof ChatMessageSchema>;

/**
 * Session metadata schema for tracking conversation characteristics
 *
 * @description Captures comprehensive metadata about user sessions including device info,
 * interaction patterns, and learning metrics. Used for analytics, personalization, and
 * system optimization.
 *
 * @example
 * ```typescript
 * const metadata: SessionMetadata = {
 *   userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
 *   messageCount: 15,
 *   knowledgeExtractionCount: 3,
 *   preferredLanguage: "en",
 *   customSettings: { theme: "dark", notifications: true }
 * };
 * ```
 *
 * @see {@link https://drizzle-orm.dev/docs/column-types/jsonb | Drizzle JSONB} for storage implementation
 */
export const SessionMetadataSchema = z
  .object({
    userAgent: z.string().optional(),
    ipAddress: z.string().optional(),
    referrer: z.string().optional(),
    sessionDuration: z.number().optional(),
    messageCount: z.number().default(0),
    knowledgeExtractionCount: z.number().default(0),
    lastKnowledgeExtraction: z.date().optional(),
    preferredLanguage: z.string().optional(),
    customSettings: z.record(z.unknown()).optional(),
  })
  .strict();

export type SessionMetadata = z.infer<typeof SessionMetadataSchema>;

/**
 * Conversation Context schema with comprehensive validation
 *
 * @description Core schema defining the complete structure of conversation contexts.
 * Includes message history, active knowledge tracking, session state management, and
 * metadata for continuous learning systems.
 *
 * @example
 * ```typescript
 * const context: ConversationContextData = {
 *   id: "123e4567-e89b-12d3-a456-426614174000",
 *   userId: "user_abc123",
 *   messages: [
 *     { role: "user", content: "Hello", timestamp: new Date() },
 *     { role: "assistant", content: "Hi there!", timestamp: new Date() }
 *   ],
 *   activeKnowledgeIds: ["knowledge_001", "knowledge_002"],
 *   learningEnabled: true,
 *   state: "active",
 *   createdAt: new Date(),
 *   lastActivity: new Date(),
 *   sessionMetadata: { messageCount: 2 }
 * };
 * ```
 *
 * @see {@link https://drizzle-orm.dev/docs/relations | Drizzle Relations} for database relationships
 */
export const ConversationContextSchema = z
  .object({
    id: z.string().uuid("Session ID must be a valid UUID"),
    userId: z
      .string()
      .optional()
      .describe("User identifier for authenticated sessions"),
    messages: z.array(ChatMessageSchema).default([]),
    activeKnowledgeIds: z
      .array(z.string().uuid())
      .default([])
      .describe("Currently relevant Knowledge Node IDs"),
    learningEnabled: z
      .boolean()
      .default(true)
      .describe("Whether to extract knowledge from this conversation"),
    state: z.enum(["active", "paused", "archived"]).default("active"),
    createdAt: z.date().default(() => new Date()),
    lastActivity: z.date().default(() => new Date()),
    sessionMetadata: SessionMetadataSchema.optional(),
  })
  .refine(
    (data) => data.messages.length === 0 || data.lastActivity >= data.createdAt,
    {
      message: "Last activity must be after or equal to creation time",
      path: ["lastActivity"],
    }
  );

export type ConversationContextData = z.infer<typeof ConversationContextSchema>;

/**
 * Drizzle table definition for conversation contexts
 *
 * @description PostgreSQL table schema for persisting conversation contexts to the database.
 * Uses JSONB columns for flexible metadata storage and array fields for knowledge tracking.
 * Includes automatic timestamp management with timezone support.
 *
 * @see {@link https://drizzle-orm.dev/docs/migrations | Drizzle Migrations} for schema evolution
 */
export const conversationContexts = pgTable("conversation_contexts", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id", { length: 255 }),
  messages: jsonb("messages").default([]).notNull(),
  activeKnowledgeIds: jsonb("active_knowledge_ids").default([]).notNull(),
  learningEnabled: boolean("learning_enabled").default(true).notNull(),
  state: varchar("state", { length: 20 }).default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
  lastActivity: timestamp("last_activity", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
  sessionMetadata: jsonb("session_metadata"),
});

export type ConversationContextTable = typeof conversationContexts;

/**
 * Conversation Context class with comprehensive operations
 *
 * @description Provides an immutable, object-oriented interface for managing conversation
 * contexts. Supports message tracking, knowledge association, session state management,
 * and comprehensive analytics. All operations return new instances to maintain immutability.
 *
 * @example
 * ```typescript
 * // Create a new conversation context
 * const context = ConversationContext.create({
 *   userId: "user_123",
 *   messages: [{ role: "user", content: "Hello" }]
 * });
 *
 * // Add a message
 * const updatedContext = context.addMessage({
 *   role: "assistant",
 *   content: "Hi there!"
 * });
 *
 * // Track knowledge extraction
 * const contextWithExtraction = context.recordKnowledgeExtraction();
 *
 * // Pause the conversation
 * const pausedContext = context.pause();
 * ```
 *
 * @see {@link https://en.wikipedia.org/wiki/Immutable_object | Immutable Objects} for design pattern
 */
export class ConversationContext {
  private readonly data: ConversationContextData;

  private constructor(data: ConversationContextData) {
    this.data = data;
  }

  // Getters for all properties
  get id(): string {
    return this.data.id;
  }
  get userId(): string | undefined {
    return this.data.userId;
  }
  get messages(): ChatMessage[] {
    return this.data.messages;
  }
  get activeKnowledgeIds(): string[] {
    return this.data.activeKnowledgeIds;
  }
  get learningEnabled(): boolean {
    return this.data.learningEnabled;
  }
  get state(): ConversationContextData["state"] {
    return this.data.state;
  }
  get createdAt(): Date {
    return this.data.createdAt;
  }
  get lastActivity(): Date {
    return this.data.lastActivity;
  }
  get sessionMetadata(): SessionMetadata | undefined {
    return this.data.sessionMetadata;
  }

  /**
   * Create a new conversation context
   *
   * @description Factory method to create a new conversation context with optional
   * initialization data. Generates UUIDs, sets defaults, and validates the structure.
   * Use this method for all new conversation instances.
   *
   * @param data - Optional initialization data for the conversation context
   * @returns A new ConversationContext instance
   *
   * @example
   * ```typescript
   * const context = ConversationContext.create({
   *   userId: "user_123",
   *   learningEnabled: true,
   *   sessionMetadata: { preferredLanguage: "en" }
   * });
   * ```
   */
  static create(
    data: Partial<ConversationContextData> = {}
  ): ConversationContext {
    const contextData: ConversationContextData = {
      id: data.id || crypto.randomUUID(),
      userId: data.userId,
      messages: data.messages || [],
      activeKnowledgeIds: data.activeKnowledgeIds || [],
      learningEnabled: data.learningEnabled ?? true,
      state: data.state || "active",
      createdAt: data.createdAt || new Date(),
      lastActivity: data.lastActivity || new Date(),
      sessionMetadata: data.sessionMetadata,
    };

    const validated = ConversationContextSchema.parse(contextData);
    return new ConversationContext(validated);
  }

  /**
   * Create from existing data
   *
   * @description Creates a ConversationContext instance from pre-validated data.
   * Use this when reconstructing from database or external sources.
   *
   * @param data - Validated conversation context data
   * @returns A new ConversationContext instance
   *
   * @example
   * ```typescript
   * const dbData = await db.select().from(conversationContexts).limit(1);
   * const context = ConversationContext.fromData(dbData[0]);
   * ```
   */
  static fromData(data: ConversationContextData): ConversationContext {
    const validated = ConversationContextSchema.parse(data);
    return new ConversationContext(validated);
  }

  /**
   * Add a message to the conversation
   *
   * @description Appends a new message to the conversation history with automatic
   * ID generation and timestamping. Updates session metadata and activity tracking.
   *
   * @param message - Message data without id and timestamp (auto-generated)
   * @returns A new ConversationContext with the added message
   *
   * @example
   * ```typescript
   * const context = context.addMessage({
   *   role: "user",
   *   content: "What time is it?",
   *   metadata: { source: "voice" }
   * });
   * ```
   */
  addMessage(
    message: Omit<ChatMessage, "id" | "timestamp">
  ): ConversationContext {
    const newMessage: ChatMessage = {
      ...message,
      id: crypto.randomUUID(),
      timestamp: new Date(),
    };

    const validatedMessage = ChatMessageSchema.parse(newMessage);

    const updatedData: ConversationContextData = {
      ...this.data,
      messages: [...this.data.messages, validatedMessage],
      lastActivity: new Date(),
      sessionMetadata: this.data.sessionMetadata
        ? {
            ...this.data.sessionMetadata,
            messageCount: (this.data.sessionMetadata.messageCount || 0) + 1,
          }
        : undefined,
    };

    return new ConversationContext(updatedData);
  }

  /**
   * Update active knowledge IDs
   *
   * @description Replaces the entire set of active knowledge IDs. Use addActiveKnowledge
   * or removeActiveKnowledge for single-item operations.
   *
   * @param knowledgeIds - New array of knowledge IDs to set as active
   * @returns A new ConversationContext with updated knowledge associations
   *
   * @example
   * ```typescript
   * const context = context.updateActiveKnowledge(["knowledge_1", "knowledge_2"]);
   * ```
   */
  updateActiveKnowledge(knowledgeIds: string[]): ConversationContext {
    const updatedData: ConversationContextData = {
      ...this.data,
      activeKnowledgeIds: knowledgeIds,
      lastActivity: new Date(),
    };

    return new ConversationContext(updatedData);
  }

  /**
   * Add knowledge ID to active set
   *
   * @description Adds a single knowledge ID to the active set without duplicates.
   * More efficient than updateActiveKnowledge for single additions.
   *
   * @param knowledgeId - Knowledge ID to add to the active set
   * @returns A new ConversationContext with the added knowledge ID
   *
   * @example
   * ```typescript
   * const context = context.addActiveKnowledge("knowledge_123");
   * ```
   */
  addActiveKnowledge(knowledgeId: string): ConversationContext {
    if (this.data.activeKnowledgeIds.includes(knowledgeId)) {
      return this;
    }

    const updatedIds = [...this.data.activeKnowledgeIds, knowledgeId];
    return this.updateActiveKnowledge(updatedIds);
  }

  /**
   * Remove knowledge ID from active set
   *
   * @description Removes a single knowledge ID from the active set.
   *
   * @param knowledgeId - Knowledge ID to remove from the active set
   * @returns A new ConversationContext with the removed knowledge ID
   *
   * @example
   * ```typescript
   * const context = context.removeActiveKnowledge("knowledge_123");
   * ```
   */
  removeActiveKnowledge(knowledgeId: string): ConversationContext {
    const updatedIds = this.data.activeKnowledgeIds.filter(
      (id) => id !== knowledgeId
    );
    return this.updateActiveKnowledge(updatedIds);
  }

  /**
   * Toggle learning enabled/disabled
   *
   * @description Enables or disables knowledge extraction from this conversation.
   * When disabled, the conversation continues but no learning events are generated.
   *
   * @param enabled - Optional boolean to explicitly set learning state
   * @returns A new ConversationContext with toggled learning state
   *
   * @example
   * ```typescript
   * // Toggle learning state
   * const context = context.toggleLearning();
   *
   * // Explicitly enable learning
   * const context = context.toggleLearning(true);
   *
   * // Explicitly disable learning
   * const context = context.toggleLearning(false);
   * ```
   */
  toggleLearning(enabled?: boolean): ConversationContext {
    const updatedData: ConversationContextData = {
      ...this.data,
      learningEnabled: enabled ?? !this.data.learningEnabled,
      lastActivity: new Date(),
    };

    return new ConversationContext(updatedData);
  }

  /**
   * Update session state
   *
   * @description Changes the conversation state (active, paused, archived).
   * Use convenience methods pause(), resume(), archive() for common operations.
   *
   * @param newState - The new state for the conversation
   * @returns A new ConversationContext with the updated state
   *
   * @example
   * ```typescript
   * const context = context.updateState("paused");
   * ```
   */
  updateState(newState: ConversationContextData["state"]): ConversationContext {
    const updatedData: ConversationContextData = {
      ...this.data,
      state: newState,
      lastActivity: new Date(),
    };

    return new ConversationContext(updatedData);
  }

  /**
   * Pause the conversation
   *
   * @description Pauses an active conversation. Paused conversations maintain state
   * but don't accept new messages until resumed.
   *
   * @returns A new ConversationContext in paused state
   *
   * @example
   * ```typescript
   * const context = context.pause();
   * ```
   */
  pause(): ConversationContext {
    return this.updateState("paused");
  }

  /**
   * Resume the conversation
   *
   * @description Resumes a paused conversation to active state.
   *
   * @returns A new ConversationContext in active state
   *
   * @example
   * ```typescript
   * const context = context.resume();
   * ```
   */
  resume(): ConversationContext {
    return this.updateState("active");
  }

  /**
   * Archive the conversation
   *
   * @description Archives the conversation for long-term storage. Archived conversations
   * are typically read-only and used for analytics or historical reference.
   *
   * @returns A new ConversationContext in archived state
   *
   * @example
   * ```typescript
   * const context = context.archive();
   * ```
   */
  archive(): ConversationContext {
    return this.updateState("archived");
  }

  /**
   * Update session metadata
   *
   * @description Updates session metadata with new values. Merges with existing metadata.
   *
   * @param metadata - Partial metadata to update
   * @returns A new ConversationContext with updated metadata
   *
   * @example
   * ```typescript
   * const context = context.updateSessionMetadata({
   *   preferredLanguage: "es",
   *   customSettings: { theme: "dark" }
   * });
   * ```
   */
  updateSessionMetadata(
    metadata: Partial<SessionMetadata>
  ): ConversationContext {
    const updatedMetadata: SessionMetadata = {
      ...this.data.sessionMetadata,
      ...metadata,
    };

    const updatedData: ConversationContextData = {
      ...this.data,
      sessionMetadata: updatedMetadata,
      lastActivity: new Date(),
    };

    return new ConversationContext(updatedData);
  }

  /**
   * Record knowledge extraction
   *
   * @description Records that knowledge was extracted from this conversation.
   * Increments the knowledge extraction count and updates the last extraction timestamp.
   *
   * @returns A new ConversationContext with updated extraction metadata
   *
   * @example
   * ```typescript
   * // After extracting knowledge from the conversation
   * const context = context.recordKnowledgeExtraction();
   * ```
   */
  recordKnowledgeExtraction(): ConversationContext {
    const currentCount =
      this.data.sessionMetadata?.knowledgeExtractionCount || 0;

    return this.updateSessionMetadata({
      knowledgeExtractionCount: currentCount + 1,
      lastKnowledgeExtraction: new Date(),
    });
  }

  /**
   * Get conversation statistics
   *
   * @description Calculates comprehensive statistics about the conversation including
   * message counts, duration, and learning metrics.
   *
   * @returns Object containing various conversation statistics
   *
   * @example
   * ```typescript
   * const stats = context.getStats();
   * console.log(`User messages: ${stats.userMessageCount}`);
   * console.log(`Session duration: ${stats.sessionDuration}ms`);
   * ```
   */
  getStats(): {
    messageCount: number;
    userMessageCount: number;
    assistantMessageCount: number;
    sessionDuration: number;
    activeKnowledgeCount: number;
    knowledgeExtractionCount: number;
  } {
    const now = new Date();
    const duration = now.getTime() - this.data.createdAt.getTime();

    return {
      messageCount: this.data.messages.length,
      userMessageCount: this.data.messages.filter((m) => m.role === "user")
        .length,
      assistantMessageCount: this.data.messages.filter(
        (m) => m.role === "assistant"
      ).length,
      sessionDuration: duration,
      activeKnowledgeCount: this.data.activeKnowledgeIds.length,
      knowledgeExtractionCount:
        this.data.sessionMetadata?.knowledgeExtractionCount || 0,
    };
  }

  /**
   * Get recent messages
   *
   * @description Retrieves the most recent messages from the conversation history.
   * Useful for context window management and recent conversation summaries.
   *
   * @param count - Number of recent messages to retrieve (default: 10)
   * @returns Array of recent messages, newest first
   *
   * @example
   * ```typescript
   * // Get last 5 messages
   * const recentMessages = context.getRecentMessages(5);
   *
   * // Get default 10 recent messages
   * const recentMessages = context.getRecentMessages();
   * ```
   */
  getRecentMessages(count = 10): ChatMessage[] {
    return this.data.messages.slice(-count);
  }

  /**
   * Get messages by role
   *
   * @description Filters messages by the specified role. Useful for extracting
   * specific types of interactions (e.g., only user messages or assistant responses).
   *
   * @param role - Role to filter messages by
   * @returns Array of messages with the specified role
   *
   * @example
   * ```typescript
   * // Get all user messages
   * const userMessages = context.getMessagesByRole("user");
   *
   * // Get all assistant responses
   * const assistantMessages = context.getMessagesByRole("assistant");
   *
   * // Get all tool invocations
   * const toolMessages = context.getMessagesByRole("tool");
   * ```
   */
  getMessagesByRole(role: ChatMessage["role"]): ChatMessage[] {
    return this.data.messages.filter((m) => m.role === role);
  }

  /**
   * Check if context is active
   *
   * @description Determines if the conversation is currently active and accepting new messages.
   *
   * @returns True if the conversation state is "active"
   *
   * @example
   * ```typescript
   * if (context.isActive()) {
   *   // Safe to add new messages
   *   context = context.addMessage({ role: "user", content: "Hello" });
   * } else {
   *   // Conversation is paused or archived
   *   context = context.resume();
   * }
   * ```
   */
  isActive(): boolean {
    return this.data.state === "active";
  }

  /**
   * Check if context is stale (no activity for specified duration)
   *
   * @description Determines if the conversation has been inactive for longer than
   * the specified duration. Useful for cleanup operations and resource management.
   *
   * @param maxInactiveMinutes - Maximum allowed inactive time in minutes (default: 30)
   * @returns True if the conversation is stale
   *
   * @example
   * ```typescript
   * // Check if conversation is stale after 15 minutes of inactivity
   * if (context.isStale(15)) {
   *   console.log("Conversation appears inactive");
   * }
   *
   * // Use default 30-minute threshold
   * if (context.isStale()) {
   *   // Handle stale conversation
   * }
   * ```
   */
  isStale(maxInactiveMinutes = DEFAULT_INACTIVE_MINUTES): boolean {
    const now = new Date();
    const inactiveTime = now.getTime() - this.data.lastActivity.getTime();
    const maxInactiveTime = maxInactiveMinutes * MILLISECONDS_PER_MINUTE;
    return inactiveTime > maxInactiveTime;
  }

  /**
   * Convert to database format for Drizzle storage
   *
   * @description Converts the conversation context to a format suitable for
   * database storage with Drizzle ORM. All nested objects are preserved as-is.
   *
   * @returns Database-compatible object representation
   *
   * @example
   * ```typescript
   * const dbData = context.toDatabase();
   * await db.insert(conversationContexts).values(dbData);
   * ```
   */
  toDatabase(): Record<string, unknown> {
    return {
      id: this.data.id,
      userId: this.data.userId,
      messages: this.data.messages,
      activeKnowledgeIds: this.data.activeKnowledgeIds,
      learningEnabled: this.data.learningEnabled,
      state: this.data.state,
      createdAt: this.data.createdAt,
      lastActivity: this.data.lastActivity,
      sessionMetadata: this.data.sessionMetadata,
    };
  }

  /**
   * Validate conversation context data
   *
   * @description Validates if the provided data conforms to the ConversationContextData type.
   * Useful for type guards and runtime validation.
   *
   * @param data - Data to validate
   * @returns True if the data is valid ConversationContextData
   *
   * @example
   * ```typescript
   * if (ConversationContext.validate(inputData)) {
   *   const context = ConversationContext.fromData(inputData);
   * } else {
   *   console.error("Invalid conversation context data");
   * }
   * ```
   */
  static validate(data: unknown): data is ConversationContextData {
    return ConversationContextSchema.safeParse(data).success;
  }

  /**
   * Convert to API format
   *
   * @description Converts the conversation context to API-compatible format.
   * Currently returns the same data, but provides a hook for future API transformations.
   *
   * @returns API-compatible object representation
   *
   * @example
   * ```typescript
   * const apiResponse = {
   *   context: context.toAPI(),
   *   stats: context.getStats()
   * };
   * ```
   */
  toAPI(): ConversationContextData {
    return { ...this.data };
  }

  /**
   * Create from database result
   *
   * @description Reconstructs a ConversationContext from database query results.
   * Handles type conversion from database types to JavaScript types.
   *
   * @param dbResult - Raw database result object
   * @returns ConversationContext instance or null if parsing fails
   *
   * @example
   * ```typescript
   * const dbResults = await db.select().from(conversationContexts);
   * const contexts = dbResults
   *   .map(ConversationContext.fromDatabaseResult)
   *   .filter((c): c is ConversationContext => c !== null);
   * ```
   */
  static fromDatabaseResult(dbResult: unknown): ConversationContext | null {
    try {
      const data: ConversationContextData = {
        id: dbResult.id,
        userId: dbResult.userId,
        messages: dbResult.messages || [],
        activeKnowledgeIds: dbResult.activeKnowledgeIds || [],
        learningEnabled: dbResult.learningEnabled,
        state: dbResult.state,
        createdAt: new Date(dbResult.createdAt),
        lastActivity: new Date(dbResult.lastActivity),
        sessionMetadata: dbResult.sessionMetadata,
      };

      return ConversationContext.fromData(data);
    } catch (error) {
      // Failed to parse database result
      return null;
    }
  }

  /**
   * Create batch of conversation contexts with validation
   *
   * @description Creates multiple conversation contexts from an array of data objects.
   * Validates each context and skips invalid entries to ensure data integrity.
   *
   * @param contexts - Array of conversation context data to create
   * @returns Array of successfully created ConversationContext instances
   *
   * @example
   * ```typescript
   * const contexts = ConversationContext.createBatch([
   *   { userId: "user1", messages: [] },
   *   { userId: "user2", messages: [] },
   *   { userId: "user3", messages: [] }
   * ]);
   *
   * console.log(`Created ${contexts.length} valid contexts`);
   * ```
   */
  static createBatch(
    contexts: Partial<ConversationContextData>[]
  ): ConversationContext[] {
    const validContexts: ConversationContext[] = [];

    for (const contextData of contexts) {
      try {
        const context = ConversationContext.create(contextData);
        validContexts.push(context);
      } catch (error) {
        // Failed to create conversation context
      }
    }

    return validContexts;
  }
}

/**
 * Helper types for conversation operations
 */

/**
 * Query parameters for filtering conversation contexts
 *
 * @description Defines the structure for querying conversation contexts with various filters.
 * Used for database queries and context retrieval operations.
 *
 * @example
 * ```typescript
 * const query: ConversationQuery = {
 *   userId: "user_123",
 *   state: "active",
 *   createdAfter: new Date("2024-01-01")
 * };
 * ```
 */
export type ConversationQuery = {
  userId?: string;
  state?: ConversationContextData["state"];
  learningEnabled?: boolean;
  createdAfter?: Date;
  lastActivityAfter?: Date;
};

/**
 * Update parameters for modifying conversation contexts
 *
 * @description Defines the structure for updating conversation context properties.
 * Used for batch updates and partial modifications.
 *
 * @example
 * ```typescript
 * const update: ConversationUpdate = {
 *   learningEnabled: false,
 *   sessionMetadata: { preferredLanguage: "es" }
 * };
 * ```
 */
export type ConversationUpdate = {
  userId?: string;
  learningEnabled?: boolean;
  state?: ConversationContextData["state"];
  sessionMetadata?: Partial<SessionMetadata>;
};

// All schemas and types are exported inline above