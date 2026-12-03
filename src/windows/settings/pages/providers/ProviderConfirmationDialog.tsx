import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';

export type ProviderConfirmation = {
  title: string;
  description: string;
  button: string;
};

export function ProviderConfirmationDialog(props: {
  value: ProviderConfirmation | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={props.value !== null}
      onOpenChange={({ open }) => {
        if (!open) props.onCancel();
      }}
    >
      <DialogContent
        testID="provider-confirm-dialog"
        role="alertdialog"
        accessibilityLabel={props.value?.title ?? '确认操作'}
        accessibilityDescription={props.value?.description}
        closeOnBackdropPress={false}
      >
        <DialogTitle>{props.value?.title}</DialogTitle>
        <DialogDescription>{props.value?.description}</DialogDescription>
        <DialogFooter style={{ flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            accessibilityLabel="取消"
            onPress={props.onCancel}
          >
            取消
          </Button>
          <Button
            accessibilityLabel={props.value?.button ?? '确认'}
            variant={
              props.value?.button === '确认删除' ? 'destructive' : 'default'
            }
            onPress={props.onConfirm}
          >
            {props.value?.button}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
