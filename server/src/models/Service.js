import mongoose from 'mongoose';
import { SERVICE_TIERS } from '../utils/constants.js';

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    ownerTeam: { type: String, required: true, trim: true, maxlength: 60 },
    tier: { type: String, enum: SERVICE_TIERS, default: 'medium' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

// Service names are unique regardless of letter case ("API" == "api").
serviceSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const Service = mongoose.model('Service', serviceSchema);
