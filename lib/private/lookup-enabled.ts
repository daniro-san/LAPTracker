// Whether `/kills` and `/player` are live (issue 922). They wait for the kills rule (#929): until a PR of their
// own turns this on and adds them to APP_COMMANDS and COMMAND_FEATURE (lib/app-commands.ts), no path
// registers them, the interactions route refuses them, and their switches are not on the officers' card. A
// value in the code on purpose: no environment variable, switch or database row can turn them on. A module
// of its own, so tests can replace it.
export const lookupsEnabled = (): boolean => false;
