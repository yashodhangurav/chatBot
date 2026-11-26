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
ConversationSchema.index({ userId: 1, updatedAt: -1 });

export const Conversation =
  mongoose.models.Conversation || mongoose.model('Conversation', ConversationSchema);
