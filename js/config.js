/* Настройки сайта вне Клода.
   api.url и api.key — адрес и открытый ключ проекта с базой команды (server/setup.sql). Ключ открытый по замыслу: он не даёт доступа к данным,
   доступ дают только логин и пароль человека. Пока поля пустые, данные живут только в браузере каждого телефона. */
(function (root) {
  var RM = root.RM = root.RM || {};
  RM.CFG = RM.CFG || {};
  RM.CFG.api = { url: '', key: '' };
  RM.CFG.version = '2026.12.23-2';
})(typeof window !== 'undefined' ? window : globalThis);
