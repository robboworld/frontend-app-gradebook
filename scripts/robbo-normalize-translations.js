/**
 * Copyright (C) 2026 Robbo <https://robbo.ru>
 * SPDX-License-Identifier: AGPL-3.0-only
 * Part of the Robbo Open edX MFE overrides. See NOTICE at repository root.
 *
 * Cleans the messages Atlas brings (`make pull_translations`, before intl-imports):
 * - Paragon comes as {string, developer_comment} objects. react-intl cannot read them and falls
 *   back to English («Dismiss», «Top of step 1»), so only the string is kept.
 * - Russian only: a space between a placeholder and its punctuation («на {siteName} .»), spaces
 *   inside quotes («« {name} »») and invisible direction marks left from RTL catalogs.
 * - Russian Paragon messages whose machine translation is broken (translated ICU keywords, which
 *   react-intl cannot parse) or reads wrong get a Robbo text.
 *
 * The same file in every MFE; robbo-overrides are not touched and still win.
 */
const fs = require('fs');
const path = require('path');

const MESSAGES_DIR = path.join('src', 'i18n', 'messages');
const SKIP = 'robbo-custom';

const PARAGON_RU = {
  'dropzone.Dropzone.invalidType': 'Подходят только файлы {typeString}.',
  'pgn.DataTable.BaseSelectionStatus.allSelectedText': 'Выбраны все: {numSelectedRows}',
  'pgn.DataTable.BaseSelectionStatus.selectedText': 'Выбрано: {numSelectedRows}',
  'pgn.DataTable.BaseSelectionStatus.selectedTextPaginated':
    'Выбрано: {numSelectedRows} (на этой странице: {numSelectedRowsOnPage})',
  'pgn.DataTable.RowStatus.statusText': 'Показаны {firstRow}–{lastRow} из {itemCount}.',
  'pgn.Dropzone.DefaultContent.fileSizeBetween': 'От {sizeMin} до {sizeMax}',
  'pgn.Dropzone.DefaultContent.fileSizeMax': 'Не больше {sizeMax}',
  'pgn.Dropzone.DefaultContent.fileSizeMin': 'Не меньше {sizeMin}',
  'pgn.Dropzone.DefaultContent.fileTypeRestriction':
    'Загрузите {count, plural, one {файлы {firstPart}} other {файлы {firstPart} или {secondPart}}}',
  'pgn.Dropzone.UploadProgress.uploadLabel': 'Загружается {filename}.',
  'pgn.ProductTour.Checkpoint.bottom-position-text': 'Конец шага {step}',
  'pgn.ProductTour.Checkpoint.top-position-text': 'Начало шага {step}',
};

const flatten = (value) => (
  value && typeof value === 'object' && typeof value.string === 'string' ? value.string : value
);

const cleanRu = (text) => text
  .replace(/[‎‏]/g, '')
  // A formatted date already ends with «г.»: «начнётся 1 января 2030 г. .»
  .replace(/(\{\w*[dD]ate\w*\}) \./g, '$1')
  .replace(/\} +([.,!?;:])/g, '}$1')
  .replace(/« +\{/g, '«{')
  .replace(/\} +»/g, '}»');

const normalizeFile = (file) => {
  const source = JSON.parse(fs.readFileSync(file, 'utf8'));
  const isRussian = path.basename(file).startsWith('ru');
  const result = Object.fromEntries(Object.entries(source).map(([key, value]) => {
    const message = flatten(value);
    if (!isRussian || typeof message !== 'string') {
      return [key, message];
    }
    return [key, PARAGON_RU[key] || cleanRu(message)];
  }));
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
};

fs.readdirSync(MESSAGES_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== SKIP)
  .forEach(({ name }) => {
    const dir = path.join(MESSAGES_DIR, name);
    fs.readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .forEach((file) => normalizeFile(path.join(dir, file)));
  });
