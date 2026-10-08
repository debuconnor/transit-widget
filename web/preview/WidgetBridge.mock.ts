// Browser stand-in for the native WidgetBridge: keeps the config in memory.
let stored: string | null = null;

export default {
  saveConfig: async (json: string) => {
    stored = json;
  },
  loadConfig: async () => stored,
};
