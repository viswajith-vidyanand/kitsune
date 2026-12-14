/** Stub for cloud SDKs the local-only engine never calls.
 *  @open-multi-agent/core statically imports these optional provider clients;
 *  Kitsune runs 100% local (llama.cpp), so the graph aliases them here. */
module.exports = new Proxy(
  {},
  {
    get: () => () => {
      throw new Error("cloud provider stub — Kitsune runs local-only");
    }
  }
);