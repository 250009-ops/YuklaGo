import { contextBridge, ipcRenderer } from "electron";
import type { AgentEvent, PortalEvent, YuklagoApi } from "../shared/types";

const api: YuklagoApi = {
  listCases: () => ipcRenderer.invoke("cases:list"),
  getCase: (id) => ipcRenderer.invoke("cases:get", id),
  createCase: (input) => ipcRenderer.invoke("cases:create", input),
  createCorrection: (id) => ipcRenderer.invoke("cases:correction", id),
  importTariff: () => ipcRenderer.invoke("tariff:import"),
  tariffInfo: () => ipcRenderer.invoke("tariff:info"),
  exportTariffTemplate: () => ipcRenderer.invoke("tariff:template"),
  previewTariff: (src) => ipcRenderer.invoke("tariff:preview", src),
  commitTariff: () => ipcRenderer.invoke("tariff:commit"),
  searchTariff: (q) => ipcRenderer.invoke("tariff:search", q),
  readFile: (caseId, fileId) => ipcRenderer.invoke("files:read", caseId, fileId),
  updateCase: (id, patch) => ipcRenderer.invoke("cases:update", id, patch),
  deleteCase: (id) => ipcRenderer.invoke("cases:delete", id),
  pickFiles: () => ipcRenderer.invoke("files:pick"),
  attachFiles: (caseId, paths) => ipcRenderer.invoke("files:attach", caseId, paths),
  attachFileData: (caseId, files) => ipcRenderer.invoke("files:attachData", caseId, files),
  removeFile: (caseId, fileId) => ipcRenderer.invoke("files:remove", caseId, fileId),
  openFile: (caseId, fileId) => ipcRenderer.invoke("files:open", caseId, fileId),
  loadSamples: (caseId) => ipcRenderer.invoke("files:samples", caseId),
  sendMessage: (caseId, text) => ipcRenderer.invoke("agent:chat", caseId, text),
  runPipeline: (caseId) => ipcRenderer.invoke("agent:run", caseId),
  recalculate: (caseId) => ipcRenderer.invoke("agent:recalc", caseId),
  cancel: (caseId) => ipcRenderer.invoke("agent:cancel", caseId),
  exportFile: (caseId, kind) => ipcRenderer.invoke("export", caseId, kind),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (s) => ipcRenderer.invoke("settings:save", s),
  setApiKey: (k) => ipcRenderer.invoke("settings:key", k),
  testApiKey: () => ipcRenderer.invoke("settings:testKey"),
  setPlanToken: (t) => ipcRenderer.invoke("settings:planToken", t),
  portalOpen: (caseId) => ipcRenderer.invoke("portal:open", caseId),
  portalState: () => ipcRenderer.invoke("portal:state"),
  portalRun: (caseId, mode, instruction) => ipcRenderer.invoke("portal:run", caseId, mode, instruction ?? null),
  portalStop: () => ipcRenderer.invoke("portal:stop"),
  portalHome: () => ipcRenderer.invoke("portal:home"),
  portalReload: () => ipcRenderer.invoke("portal:reload"),
  portalBack: () => ipcRenderer.invoke("portal:back"),
  portalBounds: (r) => ipcRenderer.send("portal:bounds", r),
  portalShowFile: (p) => ipcRenderer.invoke("portal:showFile", p),
  onPortalEvent: (cb) => {
    const handler = (_e: unknown, ev: PortalEvent) => cb(ev);
    ipcRenderer.on("portal-event", handler);
    return () => ipcRenderer.removeListener("portal-event", handler);
  },
  listClients: () => ipcRenderer.invoke("clients:list"),
  saveClient: (c) => ipcRenderer.invoke("clients:save", c),
  deleteClient: (id) => ipcRenderer.invoke("clients:delete", id),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  onEvent: (cb) => {
    const handler = (_e: unknown, ev: AgentEvent) => cb(ev);
    ipcRenderer.on("agent-event", handler);
    return () => ipcRenderer.removeListener("agent-event", handler);
  },
  platform: process.platform,
};

contextBridge.exposeInMainWorld("yuklago", api);
