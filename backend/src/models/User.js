import mongoose from 'mongoose';

const UserPreferencesSchema = new mongoose.Schema(
  {
    theme: {
      type: String,
      enum: ['system', 'light', 'dark'],
      default: 'system',
    },
    preferredProvider: {
      type: String,
      enum: ['gemini', 'groq', 'ollama'],
      default: 'gemini',
    },
    preferredModel: {
      type: String,
      default: 'gemini-2.5-flash',
      trim: true,
      maxlength: 120,
    },
    preferredChatMode: {
      type: String,
      enum: ['ask', 'agent'],
      default: 'ask',
    },
    voiceLanguage: {
      type: String,
      enum: ['en-IN', 'hi-IN'],
      default: 'en-IN',
    },
    speechRate: {
      type: Number,
      default: 1.0,
      min: 0.7,
      max: 1.2,
    },
    autoSpeak: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [80, 'Name cannot exceed 80 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email cannot exceed 254 characters.'],
    },
    passwordHash: {
      type: String,
      select: false,
    },
    avatar: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    authProvider: {
      type: String,
      enum: ['credentials', 'google', 'github'],
      default: 'credentials',
    },
    preferences: {
      type: UserPreferencesSchema,
      default: () => ({}),
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const User = mongoose.models.User || mongoose.model('User', UserSchema);
