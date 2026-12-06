import { toast } from '../game/toast';
import { t } from '../i18n';

export function Toast() {
  const msg = toast.value;
  if (!msg) return null;
  return (
    <div class="toast parchment" key={msg.id} role="status">
      {t(msg.key, msg.params)}
    </div>
  );
}
