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
import Info from 'kubai-icons/duotone/icons/info';
import Invoice from 'kubai-icons/duotone/icons/invoice';
import Keyboard from 'kubai-icons/duotone/icons/keyboard';
import Layers from 'kubai-icons/duotone/icons/layers';
import Lightbulb from 'kubai-icons/duotone/icons/lightbulb';
import Minimize from 'kubai-icons/duotone/icons/minimize';
import Pin from 'kubai-icons/duotone/icons/pin';
import Play from 'kubai-icons/duotone/icons/play';
import PlusSquare from 'kubai-icons/duotone/icons/plus-square';
import RotateCcw from 'kubai-icons/duotone/icons/rotate-ccw';
import RotateCw from 'kubai-icons/duotone/icons/rotate-cw';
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
import PlusLine from 'kubai-icons/line/icons/plus';
import type { KubaiIconData } from 'kubai-icons/runtime';

import type { colors } from '@/lib/ui/theme';

type KubaiSpec = { hue: keyof typeof colors; data: KubaiIconData };

/** 名称、配色和图标资源在此统一登记。 */
export const KUBAI_SPECS = {
  appearance: { data: Appearance, hue: 'primaryInk' },
  'arrow-right': { data: ArrowRightLine, hue: 'foreground' },
  'book-text': { data: BookText, hue: 'primaryInk' },
  'circle-arrow-up': { data: CircleArrowUp, hue: 'primaryInk' },
  'circle-alert': { data: CircleAlert, hue: 'primaryInk' },
  'circle-check': { data: CircleCheck, hue: 'success' },
  'circle-plus': { data: CirclePlus, hue: 'primaryInk' },
  'circle-x': { data: CircleX, hue: 'destructive' },
  'cloud-download': { data: CloudDownload, hue: 'primaryInk' },
  'cloud-upload': { data: CloudUpload, hue: 'primaryInk' },
  copy: { data: Copy, hue: 'primaryInk' },
  cpu: { data: Cpu, hue: 'primaryInk' },
  'eye-off': { data: EyeOff, hue: 'primaryInk' },
  eye: { data: Eye, hue: 'primaryInk' },
  'file-text': { data: FileText, hue: 'primaryInk' },
  filter: { data: Filter, hue: 'primaryInk' },
  'heart-pulse': { data: HeartPulse, hue: 'primaryInk' },
  history: { data: History, hue: 'primaryInk' },
  info: { data: Info, hue: 'primaryInk' },
  invoice: { data: Invoice, hue: 'primaryInk' },
  keyboard: { data: Keyboard, hue: 'primaryInk' },
  layers: { data: Layers, hue: 'primaryInk' },
  lightbulb: { data: Lightbulb, hue: 'warning' },
  minimize: { data: Minimize, hue: 'primaryInk' },
  pin: { data: Pin, hue: 'primaryInk' },
  play: { data: Play, hue: 'primaryInk' },
  plus: { data: PlusLine, hue: 'primaryInk' },
  'plus-square': { data: PlusSquare, hue: 'primaryInk' },
  'scan-text': { data: ScanText, hue: 'primaryInk' },
  search: { data: Search, hue: 'primaryInk' },
  server: { data: Server, hue: 'primaryInk' },
  'rotate-ccw': { data: RotateCcw, hue: 'primaryInk' },
  'rotate-cw': { data: RotateCw, hue: 'primaryInk' },
  settings: { data: Settings, hue: 'primaryInk' },
  shield: { data: Shield, hue: 'primaryInk' },
  sidebar: { data: Sidebar, hue: 'primaryInk' },
  star: { data: Star, hue: 'primaryInk' },
  stop: { data: Stop, hue: 'destructive' },
  sync: { data: Sync, hue: 'primaryInk' },
  'triangle-alert': { data: TriangleAlert, hue: 'warning' },
  'volume-1': { data: Volume, hue: 'primaryInk' },
  trash: { data: Trash, hue: 'destructive' },
} as const satisfies Record<string, KubaiSpec>;

export type KubaiIconName = keyof typeof KUBAI_SPECS;

export function iconSpec(name: KubaiIconName): KubaiSpec {
  return KUBAI_SPECS[name];
}
