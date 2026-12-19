// P09 Notifications, manager view (UC18). Owner: Nur Syarafeena. Finished example page.
import { renderNotifications } from '../notificationsList.js';

export default {
  title: 'Notifications',
  render(el, { profile }) {
    return renderNotifications(el, profile, { manager: true });
  },
};
