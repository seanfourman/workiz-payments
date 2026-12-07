// Let Metro bundle ../shared: the same validation rules the server runs.
const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../shared')]
module.exports = config
