/** Retained Feishu OpenAPI declarations from satori@662c3daff128b4b610ebbc393bac388679e60010. */
export * from './auth.ts'
export * from './im.ts'
export * from './contact.ts'
export interface AppFeedNotify {
  close_notify?: boolean
  custom_sound_text?: string
  with_custom_sound?: boolean
}
export interface AvatarInfo {
  avatar_72?: string
  avatar_240?: string
  avatar_640?: string
  avatar_origin?: string
}
export interface BatchMessageReadUser {
  read_count: string
  total_count: string
}
export interface BatchMessageRecallProgress {
  recall?: boolean
  recall_count?: number
}
export interface BatchMessageSendProgress {
  valid_user_ids_count?: number
  success_user_ids_count?: number
  read_user_ids_count?: number
}
export interface ChatMenuItem {
  action_type: 'NONE' | 'REDIRECT_LINK'
  redirect_link?: ChatMenuItemRedirectLink
  /** image_key */
  image_key?: string
  name: string
  i18n_names?: I18nNames
}
export interface ChatMenuItemRedirectLink {
  common_url?: string
  ios_url?: string
  android_url?: string
  pc_url?: string
  web_url?: string
}
export interface ChatMenuSecondLevel {
  chat_menu_item?: ChatMenuItem
}
export interface ChatMenuTopLevel {
  chat_menu_item: ChatMenuItem
  children?: ChatMenuSecondLevel[]
}
export interface ChatMenuTree {
  chat_menu_top_levels: ChatMenuTopLevel[]
}
export interface ChatTab {
  tab_name?: string
  tab_type: 'message' | 'doc_list' | 'doc' | 'pin' | 'meeting_minute' | 'chat_announcement' | 'url' | 'file' | 'files_resources' | 'images_videos' | 'task'
  tab_content?: ChatTabContent
  tab_config?: ChatTabConfig
}
export interface ChatTabConfig {
  icon_key?: string
  is_built_in?: boolean
}
export interface ChatTabContent {
  url?: string
  doc?: string
  meeting_minute?: string
  task?: string
}
export interface ChatTopNotice {
  action_type?: '1' | '2'
  message_id?: string
}
export interface Contact {
  contact_type?: 1 | 2 | 3
  contact_name?: string
}
export interface CreateTag {
  tag_type: 'tenant'
  name: string
  i18n_names?: TagI18nName[]
}
export interface CreateTagFailReason {
  duplicate_id?: string
}
export interface CustomAttr {
  id: string
  type: string
  options?: CustomAttrOptions
  i18n_name?: I18nContent[]
}
export interface CustomAttrGenericUser {
  id: string
  type: number
}
export interface CustomAttrOption {
  id: string
  value: string
  name?: string
}
export interface CustomAttrOptions {
  default_option_id?: string
  option_type: 'TEXT' | 'PICTURE'
  options: CustomAttrOption[]
}
export interface Department {
  name: string
  i18n_name?: DepartmentI18nName
  parent_department_id: string
  department_id?: string
  open_department_id?: string
  leader_user_id?: string
  chat_id?: string
  order?: string
  unit_ids?: string[]
  member_count?: number
  status?: DepartmentStatus
  leaders?: DepartmentLeader[]
  group_chat_employee_types?: number[]
  department_hrbps?: string[]
  primary_member_count?: number
}
export interface DepartmentI18nName {
  zh_cn?: string
  ja_jp?: string
  en_us?: string
}
export interface DepartmentLeader {
  leaderType: 1 | 2
  leaderID: string
}
export interface DepartmentStatus {
  is_deleted?: boolean
}
export type EeKunlunCommonI18nI18nText = Record<EeKunlunCommonI18nLanguageCode, string>
export type EeKunlunCommonI18nLanguageCode = string
export interface Emoji {
  emoji_type: string
}
export interface EmployeeTypeEnum {
  enum_id?: string
  enum_value?: string
  content: string
  enum_type: 1 | 2
  enum_status: 1 | 2
  i18n_content?: I18nContent[]
}
export interface FailedReason {
  error_code?: number
  error_message?: string
  user_id?: string
}
export interface File {
  token?: string
  name?: string
  view_type?: 1 | 2
}
export interface FollowUp {
  content: string
  i18n_contents?: I18nContent[]
}
export interface FunctionalRoleMember {
  user_id?: string
  scope_type?: 'All' | 'Part' | 'None'
  department_ids?: string[]
}
export interface FunctionalRoleMemberResult {
  user_id: string
  reason: 1 | 2 | 3 | 4 | 5 | 6
}
export interface Group {
  id: string
  name: string
  description?: string
  member_user_count?: number
  member_department_count?: number
  type?: 1 | 2
}
export interface I18nContent {
  locale?: string
  value?: string
}
export interface I18nNames {
  zh_cn?: string
  en_us?: string
  ja_jp?: string
}
export interface Image {
  width?: number
  height?: number
  token?: string
  align?: 1 | 2 | 3
}
export interface JobFamily {
  name?: string
  description?: string
  parent_job_family_id?: string
  status?: boolean
  i18n_name?: I18nContent[]
  i18n_description?: I18nContent[]
  job_family_id?: string
}
export interface JobLevel {
  name?: string
  description?: string
  order?: number
  status?: boolean
  job_level_id?: string
  i18n_name?: I18nContent[]
  i18n_description?: I18nContent[]
}
export interface JobTitle {
  job_title_id?: string
  name?: string
  i18n_name?: I18nContent[]
  status?: boolean
}
export interface ListChat {
  chat_id?: string
  avatar?: string
  name?: string
  description?: string
  owner_id?: string
  owner_id_type?: string
  external?: boolean
  /** tenant key */
  tenant_key?: string
  chat_status?: 'normal' | 'dissolved' | 'dissolved_save'
}
export interface ListMember {
  member_id_type?: string
  /** member id */
  member_id?: string
  name?: string
  /** tenant key */
  tenant_key?: string
}
export interface ListModerator {
  user_id_type?: string
  user_id?: string
  /** tenant key */
  tenant_key?: string
}
export interface Member {
  member_type: string
  member_id: string
  member_role: string
  type?: 'user' | 'chat' | 'department'
}
export interface Memberlist {
  member_id: string
  member_type: string
  member_id_type?: string
}
export interface MemberResult {
  member_id: string
  code: number
}
export interface Mention {
  /** mention key */
  key: string
  id: string
  id_type: string
  name: string
  /** tenant key */
  tenant_key?: string
}
export interface Message {
  message_id?: string
  root_id?: string
  parent_id?: string
  thread_id?: string
  msg_type?: string
  create_time?: string
  update_time?: string
  deleted?: boolean
  updated?: boolean
  chat_id?: string
  sender?: Sender
  body?: MessageBody
  mentions?: Mention[]
  upper_message_id?: string
}
export interface MessageBody {
  content: string
}
export interface MessageReaction {
  reaction_id?: string
  operator?: Operator
  action_time?: string
  reaction_type?: Emoji
}
export interface Object {
  id?: number
  api_name?: string
  label?: EeKunlunCommonI18nI18nText
  settings?: ObjectSettings
}
export interface ObjectSearchLayout {
  display_fields?: string[]
}
export interface ObjectSettings {
  display_name?: string
  allow_search_fields?: string[]
  search_layout?: ObjectSearchLayout
}
export interface OpenAppFeedCard {
  biz_id?: string
  title?: string
  avatar_key?: string
  preview?: string
  status_label?: OpenFeedStatusLabel
  buttons?: OpenAppFeedCardButtons
  link?: OpenAppFeedLink
  time_sensitive?: boolean
  notify?: AppFeedNotify
}
export interface OpenAppFeedCardButton {
  multi_url?: OpenAppFeedCardUrl
  action_type: 'url_page' | 'webhook'
  text: OpenAppFeedCardText
  button_type?: 'default' | 'primary' | 'success'
  action_map?: Record<string, string>
}
export interface OpenAppFeedCardButtons {
  buttons: OpenAppFeedCardButton[]
}
export interface OpenAppFeedCardText {
  text: string
}
export interface OpenAppFeedCardUrl {
  url?: string
  android_url?: string
  ios_url?: string
  /** PC URL */
  pc_url?: string
}
export interface OpenAppFeedLink {
  link?: string
}
export interface OpenFailedUserAppFeedCardItem {
  biz_id: string
  user_id: string
  reason?: '0' | '1' | '2' | '3' | '4'
}
export interface OpenFeedStatusLabel {
  text: string
  type: 'primary' | 'secondary' | 'success' | 'danger'
}
export interface Operator {
  operator_id: string
  operator_type: 'app' | 'user'
}
export interface PatchTag {
  /** tagid */
  id?: string
  /** tag name */
  name?: string
  i18n_names?: TagI18nName[]
}
export interface PatchTagFailReason {
  duplicate_id?: string
}
export interface Pin {
  message_id: string
  chat_id?: string
  operator_id?: string
  operator_id_type?: string
  create_time?: string
}
export interface ReadUser {
  user_id_type: string
  user_id: string
  timestamp: string
  /** tenant key */
  tenant_key?: string
}
export interface ResourceAcceptor {
  processing_type: '1' | '2' | '3'
  acceptor_user_id?: string
}
export interface RestrictedModeSetting {
  status?: boolean
  screenshot_has_permission_setting?: 'all_members' | 'not_anyone'
  download_has_permission_setting?: 'all_members' | 'not_anyone'
  message_has_permission_setting?: 'all_members' | 'not_anyone'
}
export interface Scope {
  scope_name: string
  grant_status: 1 | 2
  scope_type?: 'tenant' | 'user'
}
export interface Sender {
  id: string
  id_type: string
  sender_type: string
  /** tenant key */
  tenant_key?: string
}
export interface TagI18nName {
  locale: string
  name?: string
}
export interface TagInfo {
  /** id */
  id?: string
  tag_type?: string
  /** name */
  name?: string
  /** i18n name */
  i18n_names?: TagI18nName[]
  create_time?: string
  update_time?: string
}
export interface TagInfoWithBindVersion {
  tag_info?: TagInfo
  bind_version?: string
}
export interface Unit {
  unit_id: string
  name: string
  unit_type: string
}
export interface UnitDepartment {
  unit_id: string
  department_id: string
}
export interface User {
  union_id?: string
  user_id?: string
  open_id?: string
  name: string
  en_name?: string
  nickname?: string
  email?: string
  mobile: string
  mobile_visible?: boolean
  gender?: 0 | 1 | 2 | 3
  avatar_key?: string
  avatar?: AvatarInfo
  status?: UserStatus
  department_ids?: string[]
  leader_user_id?: string
  city?: string
  country?: string
  work_station?: string
  join_time?: number
  is_tenant_manager?: boolean
  employee_no?: string
  employee_type?: number
  orders?: UserOrder[]
  custom_attrs?: UserCustomAttr[]
  enterprise_email?: string
  job_title?: string
  is_frozen?: boolean
  geo?: string
  job_level_id?: string
  job_family_id?: string
  dotted_line_leader_user_ids?: string[]
}
export interface UserContactInfo {
  user_id?: string
  mobile?: string
  email?: string
  status?: UserStatus
}
export interface UserCustomAttr {
  type?: string
  id?: string
  value?: UserCustomAttrValue
}
export interface UserCustomAttrValue {
  text?: string
  /** URL */
  url?: string
  pc_url?: string
  option_id?: string
  generic_user?: CustomAttrGenericUser
}
export interface UserDepartmentInfo {
  department_id: string
  user_order?: number
  department_order?: number
}
export interface UserOpenAppFeedCardDeleter {
  biz_id: string
  user_id: string
}
export interface UserOpenAppFeedCardUpdater {
  app_feed_card: OpenAppFeedCard
  user_id: string
  update_fields: ('1' | '2' | '3' | '10' | '11' | '12' | '13' | '101' | '102' | '103')[]
}
export interface UserOrder {
  department_id?: string
  user_order?: number
  department_order?: number
  is_primary_dept?: boolean
}
export interface UserStatus {
  is_frozen?: boolean
  is_resigned?: boolean
  is_activated?: boolean
  is_exited?: boolean
  is_unjoin?: boolean
}
export interface WorkCity {
  work_city_id?: string
  name?: string
  i18n_name?: I18nContent[]
  status?: boolean
}
