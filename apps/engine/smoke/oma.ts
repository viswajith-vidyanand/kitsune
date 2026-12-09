/** OMA probe: can OMA's 'openai' provider reach our local llama-server? */
process.env.OPENAI_API_KEY ||= "local";
process.env.OPENAI_BASE_URL ||= "http://127.0.0.1:8080/v1";
const { OpenMultiAgent } = await import("@open-multi-agent/core");
const oma = new OpenMultiAgent({ defaultProvider: "openai", defaultModel: "kitsune-local" });
try {
  const team = oma.createTeam("probe", {
    name: "probe",
    agents: [{ name: "worker", systemPrompt: "You are terse." }],
    sharedMemory: true
  });
  const r = await oma.runTeam(team, "Say OK.");
  console.log("OMA result:", JSON.stringify(r).slice(0, 300));
  console.log("agentResults:", [...(r.agentResults?.keys() ?? [])]);
  console.log("tokens:", r.totalTokenUsage);
} catch (e) {
  console.log("OMA FAILED:", (e as Error).message.slice(0, 400));
}