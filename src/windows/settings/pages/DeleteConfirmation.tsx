import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { colors } from '@/lib/ui/theme';

export function DeleteConfirmation(props: {
  open: boolean;
  title: string;
  description: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      {/* Esc 会直接关闭原生对话框，同步结束挂载才能立即再次打开。 */}
      <DialogContent
        testID="delete-confirmation"
        animation="none"
        role="alertdialog"
        accessibilityLabel={props.title}
        accessibilityDescription={props.description}
        closeOnBackdropPress={false}
        style={{ backgroundColor: colors.card }}
      >
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter style={{ flexWrap: 'wrap' }}>
          <DialogClose accessibilityLabel="取消" variant="secondary">
            取消
          </DialogClose>
          <DialogClose
            accessibilityLabel="确认删除"
            variant="destructive"
            onPress={props.onConfirm}
          >
            确认删除
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
