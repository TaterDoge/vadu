import { type ProviderProfile } from '../../../../feature/settings/providers/config';
import { ProviderModelPicker } from './ProviderModelPicker';
import {
  type ModelControllerOptions,
  useProviderModels,
} from './use-provider-models';

type ModelFieldOptions = Omit<ModelControllerOptions, 'draft'> & {
  draft: () => Pick<ProviderProfile, 'model' | 'protocol' | 'baseUrl'>;
};

export function createProviderModelField(options: ModelFieldOptions) {
  const models = useProviderModels(options);

  function ModelField() {
    return (
      <ProviderModelPicker
        draft={options.draft}
        busy={options.busy()}
        models={models}
        onChange={options.changeModel}
      />
    );
  }

  return { ModelField, resetModels: models.resetModels };
}
