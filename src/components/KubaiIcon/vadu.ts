import type { KubaiIconData } from 'kubai-icons/runtime';

const back = { x: [-0.65, -0.65], y: [-0.65, -0.65] };
const front = { x: [0.65, 0.65], y: [0.65, 0.65] };

export const vadu: KubaiIconData = {
  name: 'vadu',
  viewBox: '0 0 16 16',
  style: 'duotone',
  tap: false,
  moves: { 0: back, 1: back, 2: front, 3: front },
  markup: `<g data-l="all">
    <g data-l="0"><path d="M1.6 4.16Q1.6 1.6 4.16 1.6H8.48Q11.04 1.6 11.04 4.16V4.96C8.16 4.96 9.76 8.64 6.24 8.64Q4 8.64 3.84 11.04Q1.6 11.04 1.6 8.48Z" fill="currentColor"/></g>
    <g data-l="1"><path d="M5.92 3.36V4.16M4 4.16H7.84M4.64 4.16Q5.12 6.4 7.68 7.2M7.2 4.16Q6.72 6.4 4.16 7.2" fill="none" stroke="#fff" stroke-width="0.768" stroke-linecap="round"/></g>
    <g data-l="2"><path d="M4.16 11.36Q4.16 8.96 6.24 8.96C10.08 8.96 8.48 5.28 11.2 5.28H11.84Q14.4 5.28 14.4 7.84V11.84Q14.4 14.4 11.84 14.4H6.72Q4.16 14.4 4.16 11.84Z" fill="#000" style="fill:var(--kd-b,#B1C6FF)"/></g>
    <g data-l="3"><path d="M8.48 12.16L10.048 8.64Q10.24 8.24 10.432 8.64L12 12.16M9.04 11.12H11.44" fill="none" stroke="currentColor" stroke-width="0.864" stroke-linecap="round" stroke-linejoin="round"/></g>
  </g>`,
};
