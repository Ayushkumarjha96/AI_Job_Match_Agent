const config = require("../config");
const AppError = require("../utils/AppError");

const localVectorStore = require("./localVectorStore");

let store = null;

/**
 * Resolve the configured vector store.
 * The rest of the app only talks to this interface, so switching to pgvector or
 * Pinecone later means adding one file and wiring it here.
 */
function getVectorStore() {
  if (store) return store;

  switch (config.vectorStore) {
    case "local":
      store = localVectorStore;
      break;
    default:
      throw new AppError(`Unknown VECTOR_STORE: ${config.vectorStore}`, 500);
  }

  return store;
}

module.exports = { getVectorStore };
