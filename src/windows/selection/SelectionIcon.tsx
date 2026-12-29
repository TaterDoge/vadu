import { cleanup, computed, effect, type Point, untracked } from 'nsh';
import { Button } from 'nsh/base';
import { displays, Window, type WindowRef } from 'nsh/desktop';
import { Selection, type TextSelection } from 'vadu-pointer';

import { KubaiIcon } from '../../components/KubaiIcon';
import { detectLanguage } from '../../feature/language/detection';
import {
  pointerSupported,
  screenPoint,
  selectionListenerReady,
} from '../../feature/permissions/accessibility';
import { Settings } from '../../feature/settings';
import {
  defaultGeneral,
  type GeneralSettings,
} from '../../feature/settings/general/config';
import { openTranslationForSelection } from '../translate/open';
import { atSelection } from '../translate/position';
import { placeOnX11 } from '../translate/x11';

const size = { width: 28, height: 28 };

export function setupSelectionTranslation(
  source: Pick<
    typeof Selection,
    'start' | 'stop' | 'current' | 'take'
  > = Selection,
) {
  if (!pointerSupported) return;
  const preferences = () => Settings.current()?.general ?? defaultGeneral;
  const enabled = computed(() => preferences().selectionTranslation);

  effect(() => {
    if (!enabled()) return;
    let panel: WindowRef | undefined;
    let displayed: { id: number; origin: Point } | undefined;
    let checked:
      { id: number; settings: GeneralSettings; matches: boolean } | undefined;
    let consumedId: number | undefined;
    let hover: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;

    function hide() {
      clearTimeout(hover);
      if (displayed) panel?.hide();
      displayed = undefined;
    }

    function canShow(settings: GeneralSettings) {
      return (
        settings.selectionTranslation &&
        (!settings.selectionClickOnly || !Window.get('main')?.state()?.visible)
      );
    }

    function matches(selected: TextSelection, settings: GeneralSettings) {
      if (checked?.id === selected.id && checked.settings === settings) {
        return checked.matches;
      }
      const text = selected.text.trim();
      const excluded = settings.selectionExcludedLanguage;
      const matches =
        text.length > 0 &&
        Array.from(text).length >= settings.selectionMinLength &&
        (excluded === null || detectLanguage(text) !== excluded);
      checked = { id: selected.id, settings, matches };
      return matches;
    }

    function openFor(id: number) {
      if (displayed?.id !== id) return;
      const settings = preferences();
      if (!canShow(settings)) return;
      const anchor = displayed.origin;
      const selected = source.take(id);
      consumedId = id;
      hide();
      if (selected && matches(selected, settings)) {
        openTranslationForSelection(selected.text, anchor);
      }
    }

    function show(selected: TextSelection) {
      const screens = displays();
      const pointer = screenPoint(selected.pointer, screens);
      if (!pointer) {
        hide();
        return;
      }
      const origin = atSelection(pointer, size, screens);
      clearTimeout(hover);
      displayed = { id: selected.id, origin };
      if (panel) {
        panel.setBounds({ origin });
        panel.show();
        placeOnX11(panel, true, origin);
        return;
      }
      panel = Window.open(
        () => (
          <Button
            style={{ ...size, alignItems: 'center', justifyContent: 'center' }}
            accessibilityLabel="翻译所选文字"
            testID="selection-translate"
            onMouseEnter={() => {
              const id = displayed?.id;
              clearTimeout(hover);
              if (id !== undefined && !preferences().selectionClickOnly) {
                hover = setTimeout(() => openFor(id), 180);
              }
            }}
            onMouseLeave={() => clearTimeout(hover)}
            onPress={() => {
              if (displayed) openFor(displayed.id);
            }}
          >
            <KubaiIcon name="vadu" size={20} />
          </Button>
        ),
        {
          id: 'selection-icon',
          title: '划词翻译',
          kind: 'panel',
          frame: 'none',
          transparent: true,
          shadow: false,
          activate: false,
          focusable: false,
          resizable: false,
          movable: false,
          closable: false,
          workspaces: 'all',
          defaultPosition: origin,
          defaultSize: size,
        },
      );
      placeOnX11(panel, true, origin);
    }

    function update() {
      const selection = source.current();
      const settings = preferences();
      if (
        !selection ||
        selection.id === consumedId ||
        !canShow(settings) ||
        !matches(selection, settings)
      ) {
        hide();
      } else if (selection.id !== displayed?.id) {
        show(selection);
      }
    }

    function checkAccess() {
      if (source.start()) {
        selectionListenerReady.set(true);
        if (poll === undefined) {
          update();
          poll = setInterval(update, 100);
        }
      } else {
        selectionListenerReady.set(false);
        clearInterval(poll);
        poll = undefined;
        hide();
      }
    }

    const permissionPoll = setInterval(checkAccess, 1000);
    cleanup(() => {
      clearInterval(permissionPoll);
      clearInterval(poll);
      hide();
      panel?.close();
      selectionListenerReady.set(null);
      source.stop();
    });
    untracked(checkAccess);
  });
}
