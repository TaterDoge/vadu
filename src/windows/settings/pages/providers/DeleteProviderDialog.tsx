import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';

export function DeleteProviderDialog(props: {
  name: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const description = () => `删除「${props.name}」及其 API Key。`;
  return (
    <Dialog
      open={props.name !== null}
      onOpenChange={(open) => {
        if (!open) props.onCancel();
      }}
    >
      <DialogContent
        testID="provider-confirm-dialog"
        role="alertdialog"
        accessibilityLabel="删除服务商？"
        accessibilityDescription={description()}
        closeOnBackdropPress={false}
      >
        <DialogTitle>删除服务商？</DialogTitle>
        <DialogDescription>{description()}</DialogDescription>
        <DialogFooter style={{ flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            accessibilityLabel="取消"
            onPress={props.onCancel}
          >
            取消
          </Button>
          <Button
            accessibilityLabel="确认删除"
            variant="destructive"
            onPress={props.onConfirm}
          >
            确认删除
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
