import { computed } from 'nsh';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';

import { Settings } from '../../../../feature/settings';
import type { ProviderProfile } from '../../../../feature/settings/providers/config';

export type TrialModel = {
  value: string;
  title: string;
  profile: ProviderProfile;
  model: string;
};

export function trialModels(): TrialModel[] {
  return (Settings.current()?.profiles ?? [])
    .filter((profile) => profile.enabled && profile.translationEnabled)
    .flatMap((profile) =>
      profile.model.map((model) => ({
        value: profile.id + '/' + model,
        title: profile.name + ' · ' + model,
        profile,
        model,
      })),
    );
}

export function TrialModelSelect(props: {
  value: string | null;
  disabled?: boolean;
  testID: string;
  accessibilityLabel: string;
  onValueChange: (value: string | null) => void;
}) {
  const models = computed(trialModels);
  return (
    <Select
      value={props.value}
      placeholder="选择服务商和模型"
      disabled={props.disabled}
      onValueChange={props.onValueChange}
    >
      <SelectTrigger
        testID={props.testID}
        accessibilityLabel={props.accessibilityLabel}
        style={{ width: '100%' }}
      />
      <SelectContent cover={false}>
        <Each of={models()}>
          {(item) => (
            <SelectItem value={item().value}>{item().title}</SelectItem>
          )}
        </Each>
      </SelectContent>
    </Select>
  );
}
