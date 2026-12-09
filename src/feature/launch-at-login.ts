import { appInfo } from 'nsh';
import { Application } from 'nsh/desktop';

// nsh run / dev 没有可注册的应用包，系统登录项 API 会拒绝。
export const launchAtLoginSupported = !appInfo().development;

export function readLaunchAtLogin() {
  return Application.launchAtLogin();
}

export function setLaunchAtLogin(enabled: boolean) {
  return Application.setLaunchAtLogin(enabled);
}
