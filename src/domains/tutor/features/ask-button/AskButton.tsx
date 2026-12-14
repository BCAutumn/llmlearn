import { Button, type ButtonVariant } from '../../../../design-system/controls/Button';
import { requestTutor, type TutorTopic } from '../../definitions/tutor';

export interface AskButtonProps {
  topic: TutorTopic;
  label: string;
  variant?: ButtonVariant | undefined;
}

/** 打开“问 AI”对话框的按钮。页面上需要同时放一个 AskDialog。 */
export function AskButton({ topic, label, variant = 'secondary' }: AskButtonProps) {
  return (
    <Button variant={variant} onClick={() => requestTutor({ topic })}>
      {label}
    </Button>
  );
}
