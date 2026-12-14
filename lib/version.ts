import versionInfo from '../public/version.json';

/** Single source of truth: public/version.json (embedded at build time). */
export const APP_VERSION: string = versionInfo.version;
export const RELEASE_NOTES: string[] = versionInfo.notes;
