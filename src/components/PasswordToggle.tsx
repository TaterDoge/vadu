import { PasswordInputToggle } from '@/components/ui/password-input';

import { KubaiIcon } from './KubaiIcon';

export function PasswordToggle(props: {
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const interaction = KubaiIcon.interaction();
  return (
    <PasswordInputToggle
      {...props}
      {...interaction.events}
      showIcon={<KubaiIcon name="eye" size={16} interaction={interaction} />}
      hideIcon={
        <KubaiIcon name="eye-off" size={16} interaction={interaction} />
      }
    />
  );
}
