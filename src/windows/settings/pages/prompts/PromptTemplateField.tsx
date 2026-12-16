import { type InputRef, Text, View } from 'nsh';

import { Button } from '@/components/ui/button';
import { Input, type InputProps } from '@/components/ui/input';

import {
  promptTextLimit,
  promptVariables,
} from '../../../../feature/settings/prompts/config';

export function PromptTemplateField(props: {
  id: string;
  label: string;
  value: string;
  readonly: boolean;
  allowInput?: boolean;
  placeholder?: string;
  hint?: string;
  class?: InputProps['class'];
  onChange: (value: string) => void;
}) {
  let input: InputRef | undefined;
  return (
    <View class="gap-1.5">
      <View class="flex-row flex-wrap items-baseline justify-between gap-x-2">
        <Text class="text-sm font-medium text-foreground">{props.label}</Text>
        <If when={props.hint}>
          <Text class="text-xs text-muted-foreground">{props.hint}</Text>
        </If>
      </View>
      <Input
        ref={(node) => {
          input = node;
        }}
        testID={props.id}
        accessibilityLabel={props.label}
        value={props.value}
        onValueChange={(value) => props.onChange(value)}
        readOnly={props.readonly}
        maxLength={promptTextLimit}
        multiline
        autoCorrect={false}
        placeholder={props.placeholder}
        class={props.class}
      />
      <View class="flex-row flex-wrap items-center gap-1">
        <Text class="mr-1 text-xs text-muted-foreground">插入变量</Text>
        {Object.entries(promptVariables)
          .filter(([key]) => key !== 'input' || props.allowInput)
          .map(([key, label]) => {
            const token = '{{' + key + '}}';
            return (
              <Button
                variant="secondary"
                size="sm"
                accessibilityLabel={'在' + props.label + '中插入' + label}
                disabled={props.readonly}
                onPress={() => {
                  input?.focus();
                  input?.insertText(token);
                }}
              >
                {label}
              </Button>
            );
          })}
      </View>
    </View>
  );
}
