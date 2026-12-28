import Appearance from 'kubai-icons/duotone/icons/appearance';
import BookText from 'kubai-icons/duotone/icons/book-text';
import CircleAlert from 'kubai-icons/duotone/icons/circle-alert';
import CircleArrowUp from 'kubai-icons/duotone/icons/circle-arrow-up';
import CircleCheck from 'kubai-icons/duotone/icons/circle-check';
import CirclePlus from 'kubai-icons/duotone/icons/circle-plus';
import CircleX from 'kubai-icons/duotone/icons/circle-x';
import CloudDownload from 'kubai-icons/duotone/icons/cloud-download';
import CloudUpload from 'kubai-icons/duotone/icons/cloud-upload';
import Copy from 'kubai-icons/duotone/icons/copy';
import Cpu from 'kubai-icons/duotone/icons/cpu';
import Eye from 'kubai-icons/duotone/icons/eye';
import EyeOff from 'kubai-icons/duotone/icons/eye-off';
import FileText from 'kubai-icons/duotone/icons/file-text';
import Filter from 'kubai-icons/duotone/icons/filter';
import HeartPulse from 'kubai-icons/duotone/icons/heart-pulse';
import History from 'kubai-icons/duotone/icons/history';
import Inbox from 'kubai-icons/duotone/icons/inbox';
import Info from 'kubai-icons/duotone/icons/info';
import Invoice from 'kubai-icons/duotone/icons/invoice';
import Keyboard from 'kubai-icons/duotone/icons/keyboard';
import Layers from 'kubai-icons/duotone/icons/layers';
import Lightbulb from 'kubai-icons/duotone/icons/lightbulb';
import Minimize from 'kubai-icons/duotone/icons/minimize';
import Pause from 'kubai-icons/duotone/icons/pause';
import Pin from 'kubai-icons/duotone/icons/pin';
import Play from 'kubai-icons/duotone/icons/play';
import PlusSquare from 'kubai-icons/duotone/icons/plus-square';
import RotateCcw from 'kubai-icons/duotone/icons/rotate-ccw';
import RotateCw from 'kubai-icons/duotone/icons/rotate-cw';
import Save from 'kubai-icons/duotone/icons/save';
import ScanText from 'kubai-icons/duotone/icons/scan-text';
import Search from 'kubai-icons/duotone/icons/search';
import Server from 'kubai-icons/duotone/icons/server';
import Settings from 'kubai-icons/duotone/icons/settings';
import Shield from 'kubai-icons/duotone/icons/shield';
import Sidebar from 'kubai-icons/duotone/icons/sidebar';
import Star from 'kubai-icons/duotone/icons/star';
import Stop from 'kubai-icons/duotone/icons/stop';
import Sync from 'kubai-icons/duotone/icons/sync';
import Trash from 'kubai-icons/duotone/icons/trash';
import TriangleAlert from 'kubai-icons/duotone/icons/triangle-alert';
import Volume from 'kubai-icons/duotone/icons/volume-1';
import ArrowRightLine from 'kubai-icons/line/icons/arrow-right';
import CheckLine from 'kubai-icons/line/icons/check';
import PlusLine from 'kubai-icons/line/icons/plus';
import type { KubaiIconData } from 'kubai-icons/runtime';

import type { colors } from '@/lib/ui/theme';

import { vadu } from './vadu';

type KubaiSpec = { hue: keyof typeof colors; data: KubaiIconData };

/** 名称、配色和图标资源在此统一登记。 */
export const KUBAI_SPECS = {
  vadu: { data: vadu, hue: 'primary' },
  appearance: { data: Appearance, hue: 'primary' },
  'arrow-right': { data: ArrowRightLine, hue: 'foreground' },
  'book-text': { data: BookText, hue: 'primary' },
  check: { data: CheckLine, hue: 'success' },
  'circle-arrow-up': { data: CircleArrowUp, hue: 'primary' },
  'circle-alert': { data: CircleAlert, hue: 'primary' },
  'circle-check': { data: CircleCheck, hue: 'success' },
  'circle-plus': { data: CirclePlus, hue: 'primary' },
  'circle-x': { data: CircleX, hue: 'destructive' },
  'cloud-download': { data: CloudDownload, hue: 'primary' },
  'cloud-upload': { data: CloudUpload, hue: 'primary' },
  copy: { data: Copy, hue: 'primary' },
  cpu: { data: Cpu, hue: 'primary' },
  'eye-off': { data: EyeOff, hue: 'primary' },
  eye: { data: Eye, hue: 'primary' },
  'file-text': { data: FileText, hue: 'primary' },
  filter: { data: Filter, hue: 'primary' },
  'heart-pulse': { data: HeartPulse, hue: 'primary' },
  history: { data: History, hue: 'primary' },
  inbox: { data: Inbox, hue: 'primary' },
  info: { data: Info, hue: 'primary' },
  invoice: { data: Invoice, hue: 'primary' },
  keyboard: { data: Keyboard, hue: 'primary' },
  layers: { data: Layers, hue: 'primary' },
  lightbulb: { data: Lightbulb, hue: 'warning' },
  minimize: { data: Minimize, hue: 'primary' },
  pause: { data: Pause, hue: 'destructive' },
  pin: { data: Pin, hue: 'primary' },
  play: { data: Play, hue: 'primary' },
  plus: { data: PlusLine, hue: 'primary' },
  'plus-square': { data: PlusSquare, hue: 'primary' },
  save: { data: Save, hue: 'primary' },
  'scan-text': { data: ScanText, hue: 'primary' },
  search: { data: Search, hue: 'primary' },
  server: { data: Server, hue: 'primary' },
  'rotate-ccw': { data: RotateCcw, hue: 'primary' },
  'rotate-cw': { data: RotateCw, hue: 'primary' },
  settings: { data: Settings, hue: 'primary' },
  shield: { data: Shield, hue: 'primary' },
  sidebar: { data: Sidebar, hue: 'primary' },
  star: { data: Star, hue: 'primary' },
  stop: { data: Stop, hue: 'destructive' },
  sync: { data: Sync, hue: 'primary' },
  'triangle-alert': { data: TriangleAlert, hue: 'warning' },
  'volume-1': { data: Volume, hue: 'primary' },
  trash: { data: Trash, hue: 'destructive' },
} as const satisfies Record<string, KubaiSpec>;

export type KubaiIconName = keyof typeof KUBAI_SPECS;

export function iconSpec(name: KubaiIconName): KubaiSpec {
  return KUBAI_SPECS[name];
}
