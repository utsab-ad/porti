
export const MODELS = {
  "qwen/qwen3-32b": {
    name: "qwen/qwen3-32b",
    maxTokens: 500000,
    maxRequests: 1000,
    tokenPerMinute: 6000, 
  },

  "openai/gpt-oss-120b": {
    name: "openai/gpt-oss-120b",
    maxTokens: 200000,
    maxRequests: 1000,
    tokenPerMinute: 8000,
  },

  "llama-3.1-8b-instant": {
    name: "llama-3.1-8b-instant",
    maxTokens: 500000,
    maxRequests: 14400,
    tokenPerMinute: 6000,
  },
  "llama-3.3-70b-versatile": {
    name: "llama-3.3-70b-versatile",
    maxTokens: 100000,
    maxRequests: 14400,
    tokenPerMinute: 12000,
  },

  "meta-llama/llama-4-scout-17b-16e-instruct" : {
    name: "meta-llama/llama-4-scout-17b-16e-instruct",
    maxTokens: 500000,
    maxRequests: 1000,
    tokenPerMinute: 30000,
  },

  "meta-llama/llama-prompt-guard-2-22m" : {
    name: "meta-llama/llama-prompt-guard-2-22m",
    maxTokens: 500000,
    maxRequests: 14400,
    tokenPerMinute: 15000,
  },
   "meta-llama/llama-prompt-guard-2-86m" : {
    name: "meta-llama/llama-prompt-guard-2-86m",
    maxTokens: 500000,
    maxRequests: 14400,
    tokenPerMinute: 15000,
  },

  "openai/gpt-oss-20b": {
    name: "openai/gpt-oss-20b",
    maxTokens: 200000,
    maxRequests: 1000,
    tokenPerMinute: 8000,
  },
  "openai/gpt-oss-safeguard-20b": {
    name: "openai/gpt-oss-safeguard-20b",
    maxTokens: 200000,
    maxRequests: 1000,
    tokenPerMinute: 8000,
  }
};