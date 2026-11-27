import mongoose from 'mongoose';

const ConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      default: 'New Chat',
      trim: true,
      maxlength: [200, 'Conversation title cannot exceed 200 characters.'],
    },
    selectedModel: {
      type: String,
      required: true,
      default: 'gemini-2.5-flash',
      trim: true,
      maxlength: 120,
    },
    provider: {
      type: String,
      enum: ['gemini', 'groq', 'ollama'],
      required: true,
      default: 'gemini',
    },
    chatMode: {
      type: String,
      enum: ['ask', 'agent'],
      required: true,
      default: 'ask',
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    pinnedAt: {
      type: Date,
      default: null,
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    lockHash: {
      type: String,
      default: null,
      select: false,
    },
    shareToken: {
      type: String,
      default: null,
    },
    sharedAt: {
      type: Date,
      default: null,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    codebaseProjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodebaseProject',
      default: null,
    },
    contextType: {
      type: String,
      enum: ['general', 'codebase'],
      default: 'general',
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

ConversationSchema.index({ userId: 1, isArchived: 1, updatedAt: -1 });
ConversationSchema.index({ userId: 1, isArchived: 1, isPinned: -1, lastMessageAt: -1, updatedAt: -1 });
ConversationSchema.index({ userId: 1, updatedAt: -1 });
ConversationSchema.index({ userId: 1, projectId: 1 });
ConversationSchema.index({ userId: 1, codebaseProjectId: 1, updatedAt: -1 });
ConversationSchema.index(
  { shareToken: 1 },
  { unique: true, partialFilterExpression: { shareToken: { $type: 'string' } } }
);

export const Conversation =
  mongoose.models.Conversation || mongoose.model('Conversation', ConversationSchema);
