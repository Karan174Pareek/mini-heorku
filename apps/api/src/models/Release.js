const mongoose = require('mongoose');

const ReleaseSchema = new mongoose.Schema({
  appSlug: {
    type: String,
    required: true,
    index: true,
  },
  commitSha: {
    type: String,
    required: true,
    index: true,
  },
  shortSha: {
    type: String,
    required: true,
  },
  ref: {
    type: String,
    default: 'refs/heads/main',
  },
  status: {
    type: String,
    enum: ['queued', 'building', 'succeeded', 'failed'],
    default: 'queued',
    index: true,
  },
  strategy: {
    type: String,
    enum: ['dockerfile', 'buildpack'],
    required: true,
  },
  image: {
    type: String,
    default: null,
  },
  digest: {
    type: String,
    default: null,
  },
  buildLog: {
    type: String,
    default: '',
  },
  startedAt: {
    type: Date,
    default: null,
  },
  finishedAt: {
    type: Date,
    default: null,
  },
  error: {
    type: String,
    default: null,
  },
  deployStatus: {
    type: String,
    enum: ['pending', 'deploying', 'deployed', 'failed'],
    default: 'pending',
    index: true,
  },
  deployedAt: {
    type: Date,
    default: null,
  },
  deployError: {
    type: String,
    default: null,
  },
  lifecycle: {
    type: String,
    enum: ['pending', 'current', 'superseded', 'failed'],
    default: 'pending',
    index: true,
  },
  configVersion: {
    type: Number,
    default: 1,
  },
  failReason: {
    type: String,
    default: null,
  },
}, {
  timestamps: true,
});

module.exports = mongoose.models.Release || mongoose.model('Release', ReleaseSchema);
