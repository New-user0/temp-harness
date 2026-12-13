/** Retained Feishu OpenAPI declarations from satori@662c3daff128b4b610ebbc393bac388679e60010. */
import type * as Lark from './index.ts'
import { Internal, type Paginated, type Pagination } from '../internal.ts'
declare module '../internal.ts' {
  interface Internal {
    im: Im.Methods
  }
}
export namespace Im {
  export interface Methods {
    message: Message.Methods
    thread: Thread.Methods
    batchMessage: BatchMessage.Methods
    image: Image.Methods
    file: File.Methods
    pin: Pin.Methods
    urlPreview: UrlPreview.Methods
    chat: Chat.Methods
    appFeedCard: AppFeedCard.Methods
    feedCard: FeedCard.Methods
    chatButton: ChatButton.Methods
    bizEntityTagRelation: BizEntityTagRelation.Methods
    tag: Tag.Methods
  }
  export namespace Message {
    export interface Methods {
      resource: Resource.Methods
      reaction: Reaction.Methods
      create(body: CreateRequest, query?: CreateQuery): Promise<CreateResponse>
      reply(message_id: string, body: ReplyRequest): Promise<ReplyResponse>
      update(message_id: string, body: UpdateRequest): Promise<UpdateResponse>
      forward(message_id: string, body: ForwardRequest, query?: ForwardQuery): Promise<ForwardResponse>
      mergeForward(body: MergeForwardRequest, query?: MergeForwardQuery): Promise<MergeForwardResponse>
      delete(message_id: string): Promise<void>
      pushFollowUp(message_id: string, body: PushFollowUpRequest): Promise<void>
      readUsers(message_id: string, query?: ReadUsersQuery): Paginated<Lark.ReadUser>
      list(query?: ListQuery): Paginated<Lark.Message>
      get(message_id: string, query?: GetQuery): Promise<GetResponse>
      urgentApp(message_id: string, body: UrgentAppRequest, query?: UrgentAppQuery): Promise<UrgentAppResponse>
      urgentSms(message_id: string, body: UrgentSmsRequest, query?: UrgentSmsQuery): Promise<UrgentSmsResponse>
      urgentPhone(message_id: string, body: UrgentPhoneRequest, query?: UrgentPhoneQuery): Promise<UrgentPhoneResponse>
      patch(message_id: string, body: PatchRequest): Promise<void>
    }
    export interface CreateRequest {
      receive_id: string
      msg_type: string
      content: string
      uuid?: string
    }
    export interface CreateQuery {
      receive_id_type: 'open_id' | 'user_id' | 'union_id' | 'email' | 'chat_id'
    }
    export interface CreateResponse {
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
      sender?: Lark.Sender
      body?: Lark.MessageBody
      mentions?: Lark.Mention[]
      upper_message_id?: string
    }
    export interface ReplyRequest {
      content: string
      msg_type: string
      reply_in_thread?: boolean
      uuid?: string
    }
    export interface ReplyResponse {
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
      sender?: Lark.Sender
      body?: Lark.MessageBody
      mentions?: Lark.Mention[]
      upper_message_id?: string
    }
    export interface UpdateRequest {
      msg_type: string
      content: string
    }
    export interface UpdateResponse {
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
      sender?: Lark.Sender
      body?: Lark.MessageBody
      mentions?: Lark.Mention[]
      upper_message_id?: string
    }
    export interface ForwardRequest {
      receive_id: string
    }
    export interface ForwardQuery {
      receive_id_type: 'open_id' | 'user_id' | 'union_id' | 'email' | 'chat_id' | 'thread_id'
      uuid?: string
    }
    export interface ForwardResponse {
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
      sender?: Lark.Sender
      body?: Lark.MessageBody
      mentions?: Lark.Mention[]
      upper_message_id?: string
    }
    export interface MergeForwardRequest {
      receive_id: string
      message_id_list: string[]
    }
    export interface MergeForwardQuery {
      receive_id_type: 'open_id' | 'user_id' | 'union_id' | 'email' | 'chat_id' | 'thread_id'
      uuid?: string
    }
    export interface MergeForwardResponse {
      message?: Lark.Message
      invalid_message_id_list?: string[]
    }
    export interface PushFollowUpRequest {
      follow_ups: Lark.FollowUp[]
    }
    export interface ReadUsersQuery extends Pagination {
      user_id_type: 'user_id' | 'union_id' | 'open_id'
    }
    export interface ListQuery extends Pagination {
      container_id_type: string
      container_id: string
      start_time?: string
      end_time?: string
      sort_type?: 'ByCreateTimeAsc' | 'ByCreateTimeDesc'
    }
    export interface GetQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
    }
    export interface GetResponse {
      /** message[] */
      items?: Lark.Message[]
    }
    export interface UrgentAppRequest {
      user_id_list: string[]
    }
    export interface UrgentAppQuery {
      user_id_type: 'user_id' | 'union_id' | 'open_id'
    }
    export interface UrgentAppResponse {
      invalid_user_id_list: string[]
    }
    export interface UrgentSmsRequest {
      user_id_list: string[]
    }
    export interface UrgentSmsQuery {
      user_id_type: 'user_id' | 'union_id' | 'open_id'
    }
    export interface UrgentSmsResponse {
      invalid_user_id_list: string[]
    }
    export interface UrgentPhoneRequest {
      user_id_list: string[]
    }
    export interface UrgentPhoneQuery {
      user_id_type: 'user_id' | 'union_id' | 'open_id'
    }
    export interface UrgentPhoneResponse {
      invalid_user_id_list: string[]
    }
    export interface PatchRequest {
      content: string
    }
    export namespace Resource {
      export interface Methods {
        get(message_id: string, file_key: string, query?: GetQuery): Promise<ArrayBuffer>
      }
      export interface GetQuery {
        type: string
      }
    }
    export namespace Reaction {
      export interface Methods {
        create(message_id: string, body: CreateRequest): Promise<CreateResponse>
        list(message_id: string, query?: ListQuery): Paginated<Lark.MessageReaction>
        delete(message_id: string, reaction_id: string): Promise<DeleteResponse>
      }
      export interface CreateRequest {
        reaction_type: Lark.Emoji
      }
      export interface CreateResponse {
        reaction_id?: string
        operator?: Lark.Operator
        action_time?: string
        reaction_type?: Lark.Emoji
      }
      export interface ListQuery extends Pagination {
        reaction_type?: string
        user_id_type?: 'open_id' | 'union_id' | 'user_id'
      }
      export interface DeleteResponse {
        reaction_id?: string
        operator?: Lark.Operator
        action_time?: string
        reaction_type?: Lark.Emoji
      }
    }
  }
  export namespace Thread {
    export interface Methods {
      forward(thread_id: string, body: ForwardRequest, query?: ForwardQuery): Promise<ForwardResponse>
    }
    export interface ForwardRequest {
      receive_id: string
    }
    export interface ForwardQuery {
      receive_id_type: 'open_id' | 'user_id' | 'union_id' | 'email' | 'chat_id' | 'thread_id'
      uuid?: string
    }
    export interface ForwardResponse {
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
      sender?: Lark.Sender
      body?: Lark.MessageBody
      mentions?: Lark.Mention[]
      upper_message_id?: string
    }
  }
  export namespace BatchMessage {
    export interface Methods {
      delete(batch_message_id: string): Promise<void>
      readUser(batch_message_id: string): Promise<ReadUserResponse>
      getProgress(batch_message_id: string): Promise<GetProgressResponse>
    }
    export interface ReadUserResponse {
      read_user?: Lark.BatchMessageReadUser
    }
    export interface GetProgressResponse {
      batch_message_send_progress?: Lark.BatchMessageSendProgress
      batch_message_recall_progress?: Lark.BatchMessageRecallProgress
    }
  }
  export namespace Image {
    export interface Methods {
      create(form: CreateForm): Promise<CreateResponse>
      get(image_key: string): Promise<ArrayBuffer>
    }
    export interface CreateForm {
      image_type: 'message' | 'avatar'
      image: Blob
    }
    export interface CreateResponse {
      image_key?: string
    }
  }
  export namespace File {
    export interface Methods {
      create(form: CreateForm): Promise<CreateResponse>
      get(file_key: string): Promise<ArrayBuffer>
    }
    export interface CreateForm {
      file_type: 'opus' | 'mp4' | 'pdf' | 'doc' | 'xls' | 'ppt' | 'stream'
      file_name: string
      duration?: number
      file: Blob
    }
    export interface CreateResponse {
      file_key?: string
    }
  }
  export namespace Pin {
    export interface Methods {
      create(body: CreateRequest): Promise<CreateResponse>
      delete(message_id: string): Promise<void>
      list(query?: ListQuery): Paginated<Lark.Pin>
    }
    export interface CreateRequest {
      message_id: string
    }
    export interface CreateResponse {
      pin?: Lark.Pin
    }
    export interface ListQuery extends Pagination {
      chat_id: string
      start_time?: string
      end_time?: string
    }
  }
  export namespace UrlPreview {
    export interface Methods {
      batchUpdate(body: BatchUpdateRequest): Promise<void>
    }
    export interface BatchUpdateRequest {
      preview_tokens: string[]
      open_ids?: string[]
    }
  }
  export namespace Chat {
    export interface Methods {
      moderation: Moderation.Methods
      topNotice: TopNotice.Methods
      managers: Managers.Methods
      members: Members.Methods
      announcement: Announcement.Methods
      tab: Tab.Methods
      menuTree: MenuTree.Methods
      menuItem: MenuItem.Methods
      create(body: CreateRequest, query?: CreateQuery): Promise<CreateResponse>
      delete(chat_id: string): Promise<void>
      update(chat_id: string, body: UpdateRequest, query?: UpdateQuery): Promise<void>
      get(chat_id: string, query?: GetQuery): Promise<GetResponse>
      list(query?: ListQuery): Paginated<Lark.ListChat>
      search(query?: SearchQuery): Paginated<Lark.ListChat>
      link(chat_id: string, body: LinkRequest): Promise<LinkResponse>
    }
    export interface CreateRequest {
      avatar?: string
      name?: string
      description?: string
      i18n_names?: Lark.I18nNames
      owner_id?: string
      user_id_list?: string[]
      bot_id_list?: string[]
      group_message_type?: 'chat' | 'thread'
      chat_mode?: string
      chat_type?: string
      join_message_visibility?: string
      leave_message_visibility?: string
      membership_approval?: string
      restricted_mode_setting?: Lark.RestrictedModeSetting
      urgent_setting?: 'only_owner' | 'all_members'
      video_conference_setting?: 'only_owner' | 'all_members'
      edit_permission?: 'only_owner' | 'all_members'
      hide_member_count_setting?: 'all_members' | 'only_owner'
    }
    export interface CreateQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      set_bot_manager?: boolean
      uuid?: string
    }
    export interface CreateResponse {
      chat_id?: string
      avatar?: string
      name?: string
      description?: string
      i18n_names?: Lark.I18nNames
      owner_id?: string
      owner_id_type?: string
      urgent_setting?: 'only_owner' | 'all_members'
      video_conference_setting?: 'only_owner' | 'all_members'
      add_member_permission?: string
      share_card_permission?: string
      at_all_permission?: string
      edit_permission?: string
      group_message_type?: string
      chat_mode?: string
      chat_type?: string
      chat_tag?: string
      external?: boolean
      /** tenant key */
      tenant_key?: string
      join_message_visibility?: string
      leave_message_visibility?: string
      membership_approval?: string
      moderation_permission?: string
      restricted_mode_setting?: Lark.RestrictedModeSetting
      hide_member_count_setting?: 'all_members' | 'only_owner'
    }
    export interface UpdateRequest {
      avatar?: string
      name?: string
      description?: string
      i18n_names?: Lark.I18nNames
      add_member_permission?: string
      share_card_permission?: string
      at_all_permission?: string
      edit_permission?: string
      owner_id?: string
      join_message_visibility?: string
      leave_message_visibility?: string
      membership_approval?: string
      restricted_mode_setting?: Lark.RestrictedModeSetting
      chat_type?: string
      group_message_type?: 'chat' | 'thread'
      urgent_setting?: 'only_owner' | 'all_members'
      video_conference_setting?: 'only_owner' | 'all_members'
      hide_member_count_setting?: 'all_members' | 'only_owner'
    }
    export interface UpdateQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
    }
    export interface GetQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
    }
    export interface GetResponse {
      avatar?: string
      name?: string
      description?: string
      i18n_names?: Lark.I18nNames
      add_member_permission?: string
      share_card_permission?: string
      at_all_permission?: string
      edit_permission?: string
      owner_id_type?: string
      owner_id?: string
      user_manager_id_list?: string[]
      bot_manager_id_list?: string[]
      group_message_type?: string
      chat_mode?: string
      chat_type?: string
      chat_tag?: string
      join_message_visibility?: string
      leave_message_visibility?: string
      membership_approval?: string
      moderation_permission?: string
      external?: boolean
      /** tenant key */
      tenant_key?: string
      user_count?: string
      bot_count?: string
      restricted_mode_setting?: Lark.RestrictedModeSetting
      urgent_setting?: 'only_owner' | 'all_members'
      video_conference_setting?: 'only_owner' | 'all_members'
      hide_member_count_setting?: 'all_members' | 'only_owner'
      chat_status?: 'normal' | 'dissolved' | 'dissolved_save'
    }
    export interface ListQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      sort_type?: 'ByCreateTimeAsc' | 'ByActiveTimeDesc'
    }
    export interface SearchQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      query?: string
    }
    export interface LinkRequest {
      validity_period?: 'week' | 'year' | 'permanently'
    }
    export interface LinkResponse {
      share_link?: string
      expire_time?: string
      is_permanent?: boolean
    }
    export namespace Moderation {
      export interface Methods {
        update(chat_id: string, body: UpdateRequest, query?: UpdateQuery): Promise<void>
        get(chat_id: string, query?: GetQuery): Promise<GetResponse>
      }
      export interface UpdateRequest {
        moderation_setting?: string
        moderator_added_list?: string[]
        moderator_removed_list?: string[]
      }
      export interface UpdateQuery {
        user_id_type?: 'user_id' | 'union_id' | 'open_id'
      }
      export interface GetQuery extends Pagination {
        user_id_type?: 'user_id' | 'union_id' | 'open_id'
      }
      export interface GetResponse {
        moderation_setting?: string
        page_token?: string
        has_more?: boolean
        items?: Lark.ListModerator[]
      }
    }
    export namespace TopNotice {
      export interface Methods {
        putTopNotice(chat_id: string, body: PutTopNoticeRequest): Promise<void>
        deleteTopNotice(chat_id: string): Promise<void>
      }
      export interface PutTopNoticeRequest {
        chat_top_notice: Lark.ChatTopNotice[]
      }
    }
    export namespace Managers {
      export interface Methods {
        addManagers(chat_id: string, body: AddManagersRequest, query?: AddManagersQuery): Promise<AddManagersResponse>
        deleteManagers(chat_id: string, body: DeleteManagersRequest, query?: DeleteManagersQuery): Promise<DeleteManagersResponse>
      }
      export interface AddManagersRequest {
        manager_ids?: string[]
      }
      export interface AddManagersQuery {
        member_id_type?: 'user_id' | 'union_id' | 'open_id' | 'app_id'
      }
      export interface AddManagersResponse {
        chat_managers?: string[]
        chat_bot_managers?: string[]
      }
      export interface DeleteManagersRequest {
        manager_ids?: string[]
      }
      export interface DeleteManagersQuery {
        member_id_type?: 'user_id' | 'union_id' | 'open_id' | 'app_id'
      }
      export interface DeleteManagersResponse {
        chat_managers?: string[]
        chat_bot_managers?: string[]
      }
    }
    export namespace Members {
      export interface Methods {
        create(chat_id: string, body: CreateRequest, query?: CreateQuery): Promise<CreateResponse>
        meJoin(chat_id: string): Promise<void>
        delete(chat_id: string, body: DeleteRequest, query?: DeleteQuery): Promise<DeleteResponse>
        get(chat_id: string, query?: GetQuery): Promise<GetResponse>
        isInChat(chat_id: string): Promise<IsInChatResponse>
      }
      export interface CreateRequest {
        id_list?: string[]
      }
      export interface CreateQuery {
        member_id_type?: 'user_id' | 'union_id' | 'open_id' | 'app_id'
        succeed_type?: 0 | 1 | 2
      }
      export interface CreateResponse {
        invalid_id_list?: string[]
        not_existed_id_list?: string[]
        pending_approval_id_list?: string[]
      }
      export interface DeleteRequest {
        id_list?: string[]
      }
      export interface DeleteQuery {
        member_id_type?: 'user_id' | 'union_id' | 'open_id' | 'app_id'
      }
      export interface DeleteResponse {
        invalid_id_list?: string[]
      }
      export interface GetQuery extends Pagination {
        member_id_type?: 'user_id' | 'union_id' | 'open_id'
      }
      export interface GetResponse {
        items?: Lark.ListMember[]
        page_token?: string
        has_more?: boolean
        member_total?: number
      }
      export interface IsInChatResponse {
        is_in_chat?: boolean
      }
    }
    export namespace Announcement {
      export interface Methods {
        patch(chat_id: string, body: PatchRequest): Promise<void>
        get(chat_id: string, query?: GetQuery): Promise<GetResponse>
      }
      export interface PatchRequest {
        revision: string
        requests?: string[]
      }
      export interface GetQuery {
        user_id_type?: 'user_id' | 'union_id' | 'open_id'
      }
      export interface GetResponse {
        content?: string
        revision?: string
        create_time?: string
        update_time?: string
        owner_id_type?: 'user_id' | 'union_id' | 'open_id' | 'app_id'
        owner_id?: string
        modifier_id_type?: 'user_id' | 'union_id' | 'open_id' | 'app_id'
        modifier_id?: string
      }
    }
    export namespace Tab {
      export interface Methods {
        create(chat_id: string, body: CreateRequest): Promise<CreateResponse>
        deleteTabs(chat_id: string, body: DeleteTabsRequest): Promise<DeleteTabsResponse>
        updateTabs(chat_id: string, body: UpdateTabsRequest): Promise<UpdateTabsResponse>
        sortTabs(chat_id: string, body: SortTabsRequest): Promise<SortTabsResponse>
        listTabs(chat_id: string): Promise<ListTabsResponse>
      }
      export interface CreateRequest {
        chat_tabs: Lark.ChatTab[]
      }
      export interface CreateResponse {
        chat_tabs?: Lark.ChatTab[]
      }
      export interface DeleteTabsRequest {
        tab_ids: string[]
      }
      export interface DeleteTabsResponse {
        chat_tabs?: Lark.ChatTab[]
      }
      export interface UpdateTabsRequest {
        chat_tabs?: Lark.ChatTab[]
      }
      export interface UpdateTabsResponse {
        chat_tabs?: Lark.ChatTab[]
      }
      export interface SortTabsRequest {
        tab_ids?: string[]
      }
      export interface SortTabsResponse {
        chat_tabs?: Lark.ChatTab[]
      }
      export interface ListTabsResponse {
        chat_tabs?: Lark.ChatTab[]
      }
    }
    export namespace MenuTree {
      export interface Methods {
        create(chat_id: string, body: CreateRequest): Promise<CreateResponse>
        delete(chat_id: string, body: DeleteRequest): Promise<DeleteResponse>
        sort(chat_id: string, body: SortRequest): Promise<SortResponse>
        get(chat_id: string): Promise<GetResponse>
      }
      export interface CreateRequest {
        menu_tree: Lark.ChatMenuTree
      }
      export interface CreateResponse {
        menu_tree?: Lark.ChatMenuTree
      }
      export interface DeleteRequest {
        chat_menu_top_level_ids: string[]
      }
      export interface DeleteResponse {
        menu_tree?: Lark.ChatMenuTree
      }
      export interface SortRequest {
        chat_menu_top_level_ids: string[]
      }
      export interface SortResponse {
        menu_tree?: Lark.ChatMenuTree
      }
      export interface GetResponse {
        menu_tree?: Lark.ChatMenuTree
      }
    }
    export namespace MenuItem {
      export interface Methods {
        patch(chat_id: string, menu_item_id: string, body: PatchRequest): Promise<PatchResponse>
      }
      export interface PatchRequest {
        update_fields: ('ICON' | 'NAME' | 'I18N_NAME' | 'REDIRECT_LINK')[]
        chat_menu_item: Lark.ChatMenuItem
      }
      export interface PatchResponse {
        chat_menu_item?: Lark.ChatMenuItem
      }
    }
  }
  export namespace AppFeedCard {
    export interface Methods {
      batch: Batch.Methods
      create(body: CreateRequest, query?: CreateQuery): Promise<CreateResponse>
    }
    export interface CreateRequest {
      app_feed_card?: Lark.OpenAppFeedCard
      user_ids?: string[]
    }
    export interface CreateQuery {
      user_id_type?: 'open_id' | 'union_id' | 'user_id'
    }
    export interface CreateResponse {
      failed_cards?: Lark.OpenFailedUserAppFeedCardItem[]
      biz_id?: string
    }
    export namespace Batch {
      export interface Methods {
        update(body: UpdateRequest, query?: UpdateQuery): Promise<UpdateResponse>
        delete(body: DeleteRequest, query?: DeleteQuery): Promise<DeleteResponse>
      }
      export interface UpdateRequest {
        feed_cards?: Lark.UserOpenAppFeedCardUpdater[]
      }
      export interface UpdateQuery {
        user_id_type?: 'open_id' | 'user_id' | 'union_id'
      }
      export interface UpdateResponse {
        failed_cards?: Lark.OpenFailedUserAppFeedCardItem[]
      }
      export interface DeleteRequest {
        feed_cards?: Lark.UserOpenAppFeedCardDeleter[]
      }
      export interface DeleteQuery {
        user_id_type?: 'open_id' | 'user_id' | 'union_id'
      }
      export interface DeleteResponse {
        failed_cards?: Lark.OpenFailedUserAppFeedCardItem[]
      }
    }
  }
  export namespace FeedCard {
    export interface Methods {
      botTimeSentive(body: BotTimeSentiveRequest, query?: BotTimeSentiveQuery): Promise<BotTimeSentiveResponse>
      patch(feed_card_id: string, body: PatchRequest, query?: PatchQuery): Promise<PatchResponse>
    }
    export interface BotTimeSentiveRequest {
      time_sensitive: boolean
      user_ids: string[]
    }
    export interface BotTimeSentiveQuery {
      user_id_type: 'open_id' | 'user_id' | 'union_id'
    }
    export interface BotTimeSentiveResponse {
      failed_user_reasons?: Lark.FailedReason[]
    }
    export interface PatchRequest {
      time_sensitive: boolean
      user_ids: string[]
    }
    export interface PatchQuery {
      user_id_type: 'open_id' | 'user_id' | 'union_id'
    }
    export interface PatchResponse {
      failed_user_reasons?: Lark.FailedReason[]
    }
  }
  export namespace ChatButton {
    export interface Methods {
      update(body: UpdateRequest, query?: UpdateQuery): Promise<UpdateResponse>
    }
    export interface UpdateRequest {
      user_ids?: string[]
      chat_id: string
      buttons?: Lark.OpenAppFeedCardButtons
    }
    export interface UpdateQuery {
      user_id_type?: 'open_id' | 'union_id' | 'user_id'
    }
    export interface UpdateResponse {
      failed_user_reasons?: Lark.FailedReason[]
    }
  }
  export namespace BizEntityTagRelation {
    export interface Methods {
      get(query?: GetQuery): Promise<GetResponse>
      create(body: CreateRequest): Promise<void>
      update(body: UpdateRequest): Promise<void>
    }
    export interface GetQuery {
      tag_biz_type: 'chat'
      biz_entity_id: string
    }
    export interface GetResponse {
      tag_info_with_bind_versions?: Lark.TagInfoWithBindVersion[]
    }
    export interface CreateRequest {
      tag_biz_type: 'chat'
      biz_entity_id: string
      tag_ids?: string[]
    }
    export interface UpdateRequest {
      tag_biz_type: 'chat'
      biz_entity_id: string
      tag_ids?: string[]
    }
  }
  export namespace Tag {
    export interface Methods {
      create(body: CreateRequest): Promise<CreateResponse>
      patch(tag_id: string, body: PatchRequest): Promise<PatchResponse>
    }
    export interface CreateRequest {
      create_tag: Lark.CreateTag
    }
    export interface CreateResponse {
      id?: string
      create_tag_fail_reason?: Lark.CreateTagFailReason
    }
    export interface PatchRequest {
      patch_tag?: Lark.PatchTag
    }
    export interface PatchResponse {
      tag_info?: Lark.TagInfo
      patch_tag_fail_reason?: Lark.PatchTagFailReason
    }
  }
}
Internal.define({
  '/im/v1/messages': {
    POST: 'im.message.create',
    GET: { name: 'im.message.list', pagination: { argIndex: 0 } },
  },
  '/im/v1/messages/{message_id}/reply': {
    POST: 'im.message.reply',
  },
  '/im/v1/messages/{message_id}': {
    PUT: 'im.message.update',
    DELETE: 'im.message.delete',
    GET: 'im.message.get',
    PATCH: 'im.message.patch',
  },
  '/im/v1/messages/{message_id}/forward': {
    POST: 'im.message.forward',
  },
  '/im/v1/messages/merge_forward': {
    POST: 'im.message.mergeForward',
  },
  '/im/v1/threads/{thread_id}/forward': {
    POST: 'im.thread.forward',
  },
  '/im/v1/messages/{message_id}/push_follow_up': {
    POST: 'im.message.pushFollowUp',
  },
  '/im/v1/messages/{message_id}/read_users': {
    GET: { name: 'im.message.readUsers', pagination: { argIndex: 1 } },
  },
  '/im/v1/messages/{message_id}/resources/{file_key}': {
    GET: { name: 'im.message.resource.get', type: 'binary' },
  },
  '/im/v1/batch_messages/{batch_message_id}': {
    DELETE: 'im.batchMessage.delete',
  },
  '/im/v1/batch_messages/{batch_message_id}/read_user': {
    GET: 'im.batchMessage.readUser',
  },
  '/im/v1/batch_messages/{batch_message_id}/get_progress': {
    GET: 'im.batchMessage.getProgress',
  },
  '/im/v1/images': {
    POST: { name: 'im.image.create', multipart: true },
  },
  '/im/v1/images/{image_key}': {
    GET: { name: 'im.image.get', type: 'binary' },
  },
  '/im/v1/files': {
    POST: { name: 'im.file.create', multipart: true },
  },
  '/im/v1/files/{file_key}': {
    GET: { name: 'im.file.get', type: 'binary' },
  },
  '/im/v1/messages/{message_id}/urgent_app': {
    PATCH: 'im.message.urgentApp',
  },
  '/im/v1/messages/{message_id}/urgent_sms': {
    PATCH: 'im.message.urgentSms',
  },
  '/im/v1/messages/{message_id}/urgent_phone': {
    PATCH: 'im.message.urgentPhone',
  },
  '/im/v1/messages/{message_id}/reactions': {
    POST: 'im.message.reaction.create',
    GET: { name: 'im.message.reaction.list', pagination: { argIndex: 1 } },
  },
  '/im/v1/messages/{message_id}/reactions/{reaction_id}': {
    DELETE: 'im.message.reaction.delete',
  },
  '/im/v1/pins': {
    POST: 'im.pin.create',
    GET: { name: 'im.pin.list', pagination: { argIndex: 0 } },
  },
  '/im/v1/pins/{message_id}': {
    DELETE: 'im.pin.delete',
  },
  '/im/v2/url_previews/batch_update': {
    POST: 'im.urlPreview.batchUpdate',
  },
  '/im/v1/chats': {
    POST: 'im.chat.create',
    GET: { name: 'im.chat.list', pagination: { argIndex: 0 } },
  },
  '/im/v1/chats/{chat_id}': {
    DELETE: 'im.chat.delete',
    PUT: 'im.chat.update',
    GET: 'im.chat.get',
  },
  '/im/v1/chats/{chat_id}/moderation': {
    PUT: 'im.chat.moderation.update',
    GET: 'im.chat.moderation.get',
  },
  '/im/v1/chats/{chat_id}/top_notice/put_top_notice': {
    POST: 'im.chat.topNotice.putTopNotice',
  },
  '/im/v1/chats/{chat_id}/top_notice/delete_top_notice': {
    POST: 'im.chat.topNotice.deleteTopNotice',
  },
  '/im/v1/chats/search': {
    GET: { name: 'im.chat.search', pagination: { argIndex: 0 } },
  },
  '/im/v1/chats/{chat_id}/link': {
    POST: 'im.chat.link',
  },
  '/im/v1/chats/{chat_id}/managers/add_managers': {
    POST: 'im.chat.managers.addManagers',
  },
  '/im/v1/chats/{chat_id}/managers/delete_managers': {
    POST: 'im.chat.managers.deleteManagers',
  },
  '/im/v1/chats/{chat_id}/members': {
    POST: 'im.chat.members.create',
    DELETE: 'im.chat.members.delete',
    GET: 'im.chat.members.get',
  },
  '/im/v1/chats/{chat_id}/members/me_join': {
    PATCH: 'im.chat.members.meJoin',
  },
  '/im/v1/chats/{chat_id}/members/is_in_chat': {
    GET: 'im.chat.members.isInChat',
  },
  '/im/v1/chats/{chat_id}/announcement': {
    PATCH: 'im.chat.announcement.patch',
    GET: 'im.chat.announcement.get',
  },
  '/im/v1/chats/{chat_id}/chat_tabs': {
    POST: 'im.chat.tab.create',
  },
  '/im/v1/chats/{chat_id}/chat_tabs/delete_tabs': {
    DELETE: 'im.chat.tab.deleteTabs',
  },
  '/im/v1/chats/{chat_id}/chat_tabs/update_tabs': {
    POST: 'im.chat.tab.updateTabs',
  },
  '/im/v1/chats/{chat_id}/chat_tabs/sort_tabs': {
    POST: 'im.chat.tab.sortTabs',
  },
  '/im/v1/chats/{chat_id}/chat_tabs/list_tabs': {
    GET: 'im.chat.tab.listTabs',
  },
  '/im/v1/chats/{chat_id}/menu_tree': {
    POST: 'im.chat.menuTree.create',
    DELETE: 'im.chat.menuTree.delete',
    GET: 'im.chat.menuTree.get',
  },
  '/im/v1/chats/{chat_id}/menu_items/{menu_item_id}': {
    PATCH: 'im.chat.menuItem.patch',
  },
  '/im/v1/chats/{chat_id}/menu_tree/sort': {
    POST: 'im.chat.menuTree.sort',
  },
  '/im/v2/app_feed_card': {
    POST: 'im.appFeedCard.create',
  },
  '/im/v2/app_feed_card/batch': {
    PUT: 'im.appFeedCard.batch.update',
    DELETE: 'im.appFeedCard.batch.delete',
  },
  '/im/v2/feed_cards/bot_time_sentive': {
    PATCH: 'im.feedCard.botTimeSentive',
  },
  '/im/v2/chat_button': {
    PUT: 'im.chatButton.update',
  },
  '/im/v2/feed_cards/{feed_card_id}': {
    PATCH: 'im.feedCard.patch',
  },
  '/im/v2/biz_entity_tag_relation': {
    GET: 'im.bizEntityTagRelation.get',
    POST: 'im.bizEntityTagRelation.create',
    PUT: 'im.bizEntityTagRelation.update',
  },
  '/im/v2/tags': {
    POST: 'im.tag.create',
  },
  '/im/v2/tags/{tag_id}': {
    PATCH: 'im.tag.patch',
  },
})
