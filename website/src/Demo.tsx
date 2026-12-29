import { useState } from 'react';

const windows = [
  {
    name: '翻译浮窗',
    image: 'translate',
    width: 960,
    height: 730,
    alt: 'Vadu 翻译浮窗中的 DeepSeek 和 OpenAI 译文',
  },
  {
    name: '设置窗口',
    image: 'appearance',
    width: 1920,
    height: 1240,
    alt: 'Vadu 外观设置中的显示模式、主题色与三种界面风格',
  },
];

export function Demo() {
  const [index, setIndex] = useState(0);
  return (
    <figure className="showcase">
      <div className="scenery" data-type="media" />
      <div
        className="shot-switch"
        data-frame
        role="group"
        aria-label="切换产品截图"
      >
        {windows.map(({ name }, i) => (
          <button
            key={name}
            aria-pressed={index === i}
            onClick={() => setIndex(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="shot-stage">
        {windows.map(({ image, alt, width, height }, i) => (
          <img
            key={image}
            hidden={index !== i}
            src={`./screens/${image}.webp`}
            alt={alt}
            width={width}
            height={height}
            className={image}
          />
        ))}
      </div>
    </figure>
  );
}
