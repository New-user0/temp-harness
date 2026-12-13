/** Retained Feishu OpenAPI declarations from satori@662c3daff128b4b610ebbc393bac388679e60010. */
import type * as Lark from './index.ts'
import { Internal, type Paginated, type Pagination } from '../internal.ts'
declare module '../internal.ts' {
  interface Internal {
    contact: Contact.Methods
  }
}
export namespace Contact {
  export interface Methods {
    scope: Scope.Methods
    user: User.Methods
    group: Group.Methods
    customAttr: CustomAttr.Methods
    employeeTypeEnum: EmployeeTypeEnum.Methods
    department: Department.Methods
    unit: Unit.Methods
    functionalRole: FunctionalRole.Methods
    jobLevel: JobLevel.Methods
    jobFamily: JobFamily.Methods
    jobTitle: JobTitle.Methods
    workCity: WorkCity.Methods
  }
  export namespace Scope {
    export interface Methods {
      list(query?: ListQuery): Promise<ListResponse>
    }
    export interface ListQuery extends Pagination {
      user_id_type?: 'open_id' | 'union_id' | 'user_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface ListResponse {
      department_ids?: string[]
      user_ids?: string[]
      group_ids?: string[]
      has_more?: boolean
      page_token?: string
    }
  }
  export namespace User {
    export interface Methods {
      create(body: CreateRequest, query?: CreateQuery): Promise<CreateResponse>
      patch(user_id: string, body: PatchRequest, query?: PatchQuery): Promise<PatchResponse>
      updateUserId(user_id: string, body: UpdateUserIdRequest, query?: UpdateUserIdQuery): Promise<void>
      get(user_id: string, query?: GetQuery): Promise<GetResponse>
      batch(query?: BatchQuery): Promise<BatchResponse>
      findByDepartment(query?: FindByDepartmentQuery): Paginated<Lark.User>
      batchGetId(body: BatchGetIdRequest, query?: BatchGetIdQuery): Promise<BatchGetIdResponse>
      delete(user_id: string, body: DeleteRequest, query?: DeleteQuery): Promise<void>
      resurrect(user_id: string, body: ResurrectRequest, query?: ResurrectQuery): Promise<void>
      list(query?: ListQuery): Paginated<Lark.User>
      update(user_id: string, body: UpdateRequest, query?: UpdateQuery): Promise<UpdateResponse>
    }
    export const enum CreateRequestGender {
      Unkown = 0,
      Male = 1,
      Female = 2,
      Others = 3,
    }
    export interface CreateRequest {
      user_id?: string
      name: string
      en_name?: string
      nickname?: string
      email?: string
      mobile: string
      mobile_visible?: boolean
      gender?: CreateRequestGender
      avatar_key?: string
      department_ids: string[]
      leader_user_id?: string
      city?: string
      country?: string
      work_station?: string
      join_time?: number
      employee_no?: string
      employee_type: number
      orders?: Lark.UserOrder[]
      custom_attrs?: Lark.UserCustomAttr[]
      enterprise_email?: string
      job_title?: string
      geo?: string
      job_level_id?: string
      job_family_id?: string
      subscription_ids?: string[]
      dotted_line_leader_user_ids?: string[]
    }
    export interface CreateQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
      client_token?: string
    }
    export interface CreateResponse {
      user?: Lark.User
    }
    export const enum PatchRequestGender {
      Unkown = 0,
      Male = 1,
      Female = 2,
      Others = 3,
    }
    export interface PatchRequest {
      name?: string
      en_name?: string
      nickname?: string
      email?: string
      mobile?: string
      mobile_visible?: boolean
      gender?: PatchRequestGender
      avatar_key?: string
      department_ids?: string[]
      leader_user_id?: string
      city?: string
      country?: string
      work_station?: string
      join_time?: number
      employee_no?: string
      employee_type?: number
      orders?: Lark.UserOrder[]
      custom_attrs?: Lark.UserCustomAttr[]
      enterprise_email?: string
      job_title?: string
      is_frozen?: boolean
      job_level_id?: string
      job_family_id?: string
      subscription_ids?: string[]
      dotted_line_leader_user_ids?: string[]
    }
    export interface PatchQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface PatchResponse {
      user?: Lark.User
    }
    export interface UpdateUserIdRequest {
      new_user_id: string
    }
    export interface UpdateUserIdQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
    }
    export interface GetQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface GetResponse {
      user?: Lark.User
    }
    export interface BatchQuery {
      user_ids: string[]
      user_id_type?: 'open_id' | 'union_id' | 'user_id'
      department_id_type?: 'open_department_id' | 'department_id'
    }
    export interface BatchResponse {
      items?: Lark.User[]
    }
    export interface FindByDepartmentQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
      department_id: string
    }
    export interface BatchGetIdRequest {
      emails?: string[]
      mobiles?: string[]
      include_resigned?: boolean
    }
    export interface BatchGetIdQuery {
      user_id_type?: 'open_id' | 'union_id' | 'user_id'
    }
    export interface BatchGetIdResponse {
      user_list?: Lark.UserContactInfo[]
    }
    export interface DeleteRequest {
      department_chat_acceptor_user_id?: string
      external_chat_acceptor_user_id?: string
      docs_acceptor_user_id?: string
      calendar_acceptor_user_id?: string
      application_acceptor_user_id?: string
      minutes_acceptor_user_id?: string
      survey_acceptor_user_id?: string
      email_acceptor?: Lark.ResourceAcceptor
      anycross_acceptor_user_id?: string
    }
    export interface DeleteQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
    }
    export interface ResurrectRequest {
      departments?: Lark.UserDepartmentInfo[]
      subscription_ids?: string[]
    }
    export interface ResurrectQuery {
      user_id_type?: 'open_id' | 'union_id' | 'user_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface ListQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
      department_id?: string
    }
    export const enum UpdateRequestGender {
      Unkown = 0,
      Male = 1,
      Female = 2,
      Others = 3,
    }
    export interface UpdateRequest {
      name: string
      en_name?: string
      nickname?: string
      email?: string
      mobile: string
      mobile_visible?: boolean
      gender?: UpdateRequestGender
      avatar_key?: string
      department_ids: string[]
      leader_user_id?: string
      city?: string
      country?: string
      work_station?: string
      join_time?: number
      employee_no?: string
      employee_type: number
      orders?: Lark.UserOrder[]
      custom_attrs?: Lark.UserCustomAttr[]
      enterprise_email?: string
      job_title?: string
      is_frozen?: boolean
    }
    export interface UpdateQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface UpdateResponse {
      user?: Lark.User
    }
  }
  export namespace Group {
    export interface Methods {
      member: Member.Methods
      create(body: CreateRequest, query?: CreateQuery): Promise<CreateResponse>
      patch(group_id: string, body: PatchRequest, query?: PatchQuery): Promise<void>
      get(group_id: string, query?: GetQuery): Promise<GetResponse>
      simplelist(query?: SimplelistQuery): Paginated<Lark.Group, 'grouplist'>
      memberBelong(query?: MemberBelongQuery): Paginated<string, 'group_list'>
      delete(group_id: string): Promise<void>
    }
    export const enum CreateRequestType {
      Assign = 1,
      Dynamic = 2,
    }
    export interface CreateRequest {
      name: string
      description?: string
      type?: CreateRequestType
      group_id?: string
    }
    export interface CreateQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'open_department_id' | 'department_id'
    }
    export interface CreateResponse {
      group_id: string
    }
    export interface PatchRequest {
      name?: string
      description?: string
    }
    export interface PatchQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface GetQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'open_department_id' | 'department_id'
    }
    export interface GetResponse {
      group: Lark.Group
    }
    export const enum SimplelistQueryType {
      Assign = 1,
      Dynamic = 2,
    }
    export interface SimplelistQuery extends Pagination {
      type?: SimplelistQueryType
    }
    export const enum MemberBelongQueryGroupType {
      Assign = 1,
      Dynamic = 2,
    }
    export interface MemberBelongQuery extends Pagination {
      member_id: string
      member_id_type?: 'open_id' | 'union_id' | 'user_id'
      group_type?: MemberBelongQueryGroupType
    }
    export namespace Member {
      export interface Methods {
        add(group_id: string, body: AddRequest): Promise<void>
        batchAdd(group_id: string, body: BatchAddRequest): Promise<BatchAddResponse>
        simplelist(group_id: string, query?: SimplelistQuery): Paginated<Lark.Memberlist, 'memberlist'>
        remove(group_id: string, body: RemoveRequest): Promise<void>
        batchRemove(group_id: string, body: BatchRemoveRequest): Promise<void>
      }
      export interface AddRequest {
        member_type: 'user'
        member_id_type: 'open_id' | 'union_id' | 'user_id'
        member_id: string
      }
      export interface BatchAddRequest {
        members?: Lark.Memberlist[]
      }
      export interface BatchAddResponse {
        results?: Lark.MemberResult[]
      }
      export interface SimplelistQuery extends Pagination {
        member_id_type?: 'open_id' | 'union_id' | 'user_id' | 'department_id'
        member_type?: 'user' | 'department'
      }
      export interface RemoveRequest {
        member_type: 'user'
        member_id: string
        member_id_type: 'open_id' | 'union_id' | 'user_id'
      }
      export interface BatchRemoveRequest {
        members: Lark.Memberlist[]
      }
    }
  }
  export namespace CustomAttr {
    export interface Methods {
      list(query?: Pagination): Paginated<Lark.CustomAttr>
    }
  }
  export namespace EmployeeTypeEnum {
    export interface Methods {
      create(body: CreateRequest): Promise<CreateResponse>
      update(enum_id: string, body: UpdateRequest): Promise<UpdateResponse>
      list(query?: Pagination): Paginated<Lark.EmployeeTypeEnum>
      delete(enum_id: string): Promise<void>
    }
    export const enum CreateRequestEnumType {
      Defualt = 1,
      Custom = 2,
    }
    export const enum CreateRequestEnumStatus {
      Active = 1,
      Inactive = 2,
    }
    export interface CreateRequest {
      content: string
      enum_type: CreateRequestEnumType
      enum_status: CreateRequestEnumStatus
      i18n_content?: Lark.I18nContent[]
    }
    export interface CreateResponse {
      employee_type_enum?: Lark.EmployeeTypeEnum
    }
    export const enum UpdateRequestEnumType {
      Defualt = 1,
      Custom = 2,
    }
    export const enum UpdateRequestEnumStatus {
      Active = 1,
      Inactive = 2,
    }
    export interface UpdateRequest {
      content: string
      enum_type: UpdateRequestEnumType
      enum_status: UpdateRequestEnumStatus
      i18n_content?: Lark.I18nContent[]
    }
    export interface UpdateResponse {
      employee_type_enum?: Lark.EmployeeTypeEnum
    }
  }
  export namespace Department {
    export interface Methods {
      create(body: CreateRequest, query?: CreateQuery): Promise<CreateResponse>
      patch(department_id: string, body: PatchRequest, query?: PatchQuery): Promise<PatchResponse>
      update(department_id: string, body: UpdateRequest, query?: UpdateQuery): Promise<UpdateResponse>
      updateDepartmentId(department_id: string, body: UpdateDepartmentIdRequest, query?: UpdateDepartmentIdQuery): Promise<void>
      unbindDepartmentChat(body: UnbindDepartmentChatRequest, query?: UnbindDepartmentChatQuery): Promise<void>
      get(department_id: string, query?: GetQuery): Promise<GetResponse>
      batch(query?: BatchQuery): Promise<BatchResponse>
      children(department_id: string, query?: ChildrenQuery): Paginated<Lark.Department>
      parent(query?: ParentQuery): Paginated<Lark.Department>
      search(body: SearchRequest, query?: SearchQuery): Paginated<Lark.Department>
      delete(department_id: string, query?: DeleteQuery): Promise<void>
      list(query?: ListQuery): Paginated<Lark.Department>
    }
    export interface CreateRequest {
      name: string
      i18n_name?: Lark.DepartmentI18nName
      parent_department_id: string
      department_id?: string
      leader_user_id?: string
      order?: string
      create_group_chat?: boolean
      leaders?: Lark.DepartmentLeader[]
      group_chat_employee_types?: number[]
      department_hrbps?: string[]
    }
    export interface CreateQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
      client_token?: string
    }
    export interface CreateResponse {
      department?: Lark.Department
    }
    export interface PatchRequest {
      name?: string
      i18n_name?: Lark.DepartmentI18nName
      parent_department_id?: string
      /** leaderID */
      leader_user_id?: string
      order?: string
      create_group_chat?: boolean
      leaders?: Lark.DepartmentLeader[]
      group_chat_employee_types?: number[]
      department_hrbps?: string[]
    }
    export interface PatchQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface PatchResponse {
      department?: Lark.Department
    }
    export interface UpdateRequest {
      name: string
      i18n_name?: Lark.DepartmentI18nName
      parent_department_id: string
      /** LeaderID */
      leader_user_id?: string
      order?: string
      create_group_chat?: boolean
      leaders?: Lark.DepartmentLeader[]
      group_chat_employee_types?: number[]
    }
    export interface UpdateQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface UpdateResponse {
      department?: Lark.Department
    }
    export interface UpdateDepartmentIdRequest {
      new_department_id: string
    }
    export interface UpdateDepartmentIdQuery {
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface UnbindDepartmentChatRequest {
      department_id: string
    }
    export interface UnbindDepartmentChatQuery {
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface GetQuery {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface GetResponse {
      department?: Lark.Department
    }
    export interface BatchQuery {
      department_ids: string[]
      department_id_type?: 'open_department_id' | 'department_id'
      user_id_type?: 'open_id' | 'union_id' | 'user_id'
    }
    export interface BatchResponse {
      items?: Lark.Department[]
    }
    export interface ChildrenQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
      fetch_child?: boolean
    }
    export interface ParentQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
      department_id: string
    }
    export interface SearchRequest {
      query: string
    }
    export interface SearchQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface DeleteQuery {
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface ListQuery extends Pagination {
      user_id_type?: 'user_id' | 'union_id' | 'open_id'
      department_id_type?: 'department_id' | 'open_department_id'
      parent_department_id?: string
      fetch_child?: boolean
    }
  }
  export namespace Unit {
    export interface Methods {
      create(body: CreateRequest): Promise<CreateResponse>
      patch(unit_id: string, body: PatchRequest): Promise<void>
      bindDepartment(body: BindDepartmentRequest): Promise<void>
      unbindDepartment(body: UnbindDepartmentRequest): Promise<void>
      listDepartment(query?: ListDepartmentQuery): Paginated<Lark.UnitDepartment, 'departmentlist'>
      get(unit_id: string): Promise<GetResponse>
      list(query?: Pagination): Paginated<Lark.Unit, 'unitlist'>
      delete(unit_id: string): Promise<void>
    }
    export interface CreateRequest {
      unit_id?: string
      name: string
      unit_type: string
    }
    export interface CreateResponse {
      unit_id: string
    }
    export interface PatchRequest {
      name?: string
    }
    export interface BindDepartmentRequest {
      unit_id: string
      department_id: string
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface UnbindDepartmentRequest {
      unit_id: string
      department_id: string
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface ListDepartmentQuery extends Pagination {
      unit_id: string
      department_id_type?: 'department_id' | 'open_department_id'
    }
    export interface GetResponse {
      unit: Lark.Unit
    }
  }
  export namespace FunctionalRole {
    export interface Methods {
      member: Member.Methods
      create(body: CreateRequest): Promise<CreateResponse>
      update(role_id: string, body: UpdateRequest): Promise<void>
      delete(role_id: string): Promise<void>
    }
    export interface CreateRequest {
      role_name: string
    }
    export interface CreateResponse {
      role_id: string
    }
    export interface UpdateRequest {
      role_name: string
    }
    export namespace Member {
      export interface Methods {
        batchCreate(role_id: string, body: BatchCreateRequest, query?: BatchCreateQuery): Promise<BatchCreateResponse>
        scopes(role_id: string, body: ScopesRequest, query?: ScopesQuery): Promise<ScopesResponse>
        get(role_id: string, member_id: string, query?: GetQuery): Promise<GetResponse>
        list(role_id: string, query?: ListQuery): Paginated<Lark.FunctionalRoleMember, 'members'>
        batchDelete(role_id: string, body: BatchDeleteRequest, query?: BatchDeleteQuery): Promise<BatchDeleteResponse>
      }
      export interface BatchCreateRequest {
        members: string[]
      }
      export interface BatchCreateQuery {
        user_id_type?: 'open_id' | 'union_id' | 'user_id'
      }
      export interface BatchCreateResponse {
        results?: Lark.FunctionalRoleMemberResult[]
      }
      export interface ScopesRequest {
        members: string[]
        departments: string[]
      }
      export interface ScopesQuery {
        user_id_type?: 'open_id' | 'union_id' | 'user_id'
        department_id_type?: 'department_id' | 'open_department_id'
      }
      export interface ScopesResponse {
        results?: Lark.FunctionalRoleMemberResult[]
      }
      export interface GetQuery {
        user_id_type?: 'open_id' | 'union_id' | 'user_id'
        department_id_type?: 'department_id' | 'open_department_id'
      }
      export interface GetResponse {
        member?: Lark.FunctionalRoleMember
      }
      export interface ListQuery extends Pagination {
        user_id_type?: 'open_id' | 'union_id' | 'user_id'
        department_id_type?: 'department_id' | 'open_department_id'
      }
      export interface BatchDeleteRequest {
        members?: string[]
      }
      export interface BatchDeleteQuery {
        user_id_type?: 'open_id' | 'union_id' | 'user_id'
      }
      export interface BatchDeleteResponse {
        result?: Lark.FunctionalRoleMemberResult[]
      }
    }
  }
  export namespace JobLevel {
    export interface Methods {
      create(body: CreateRequest): Promise<CreateResponse>
      update(job_level_id: string, body: UpdateRequest): Promise<UpdateResponse>
      get(job_level_id: string): Promise<GetResponse>
      list(query?: ListQuery): Paginated<Lark.JobLevel>
      delete(job_level_id: string): Promise<void>
    }
    export interface CreateRequest {
      name: string
      description?: string
      order?: number
      status: boolean
      i18n_name?: Lark.I18nContent[]
      i18n_description?: Lark.I18nContent[]
    }
    export interface CreateResponse {
      job_level?: Lark.JobLevel
    }
    export interface UpdateRequest {
      name?: string
      description?: string
      order?: number
      status?: boolean
      i18n_name?: Lark.I18nContent[]
      i18n_description?: Lark.I18nContent[]
    }
    export interface UpdateResponse {
      job_level?: Lark.JobLevel
    }
    export interface GetResponse {
      job_level?: Lark.JobLevel
    }
    export interface ListQuery extends Pagination {
      name?: string
    }
  }
  export namespace JobFamily {
    export interface Methods {
      create(body: CreateRequest): Promise<CreateResponse>
      update(job_family_id: string, body: UpdateRequest): Promise<UpdateResponse>
      get(job_family_id: string): Promise<GetResponse>
      list(query?: ListQuery): Paginated<Lark.JobFamily>
      delete(job_family_id: string): Promise<void>
    }
    export interface CreateRequest {
      name: string
      description?: string
      parent_job_family_id?: string
      status: boolean
      i18n_name?: Lark.I18nContent[]
      i18n_description?: Lark.I18nContent[]
    }
    export interface CreateResponse {
      job_family?: Lark.JobFamily
    }
    export interface UpdateRequest {
      name?: string
      description?: string
      parent_job_family_id?: string
      status?: boolean
      i18n_name?: Lark.I18nContent[]
      i18n_description?: Lark.I18nContent[]
    }
    export interface UpdateResponse {
      job_family?: Lark.JobFamily
    }
    export interface GetResponse {
      job_family?: Lark.JobFamily
    }
    export interface ListQuery extends Pagination {
      name?: string
    }
  }
  export namespace JobTitle {
    export interface Methods {
      get(job_title_id: string): Promise<GetResponse>
      list(query?: Pagination): Paginated<Lark.JobTitle>
    }
    export interface GetResponse {
      job_title?: Lark.JobTitle
    }
  }
  export namespace WorkCity {
    export interface Methods {
      get(work_city_id: string): Promise<GetResponse>
      list(query?: Pagination): Paginated<Lark.WorkCity>
    }
    export interface GetResponse {
      work_city?: Lark.WorkCity
    }
  }
}
Internal.define({
  '/contact/v3/scopes': {
    GET: 'contact.scope.list',
  },
  '/contact/v3/users': {
    POST: 'contact.user.create',
    GET: { name: 'contact.user.list', pagination: { argIndex: 0 } },
  },
  '/contact/v3/users/{user_id}': {
    PATCH: 'contact.user.patch',
    GET: 'contact.user.get',
    DELETE: 'contact.user.delete',
    PUT: 'contact.user.update',
  },
  '/contact/v3/users/{user_id}/update_user_id': {
    PATCH: 'contact.user.updateUserId',
  },
  '/contact/v3/users/batch': {
    GET: 'contact.user.batch',
  },
  '/contact/v3/users/find_by_department': {
    GET: { name: 'contact.user.findByDepartment', pagination: { argIndex: 0 } },
  },
  '/contact/v3/users/batch_get_id': {
    POST: 'contact.user.batchGetId',
  },
  '/contact/v3/users/{user_id}/resurrect': {
    POST: 'contact.user.resurrect',
  },
  '/contact/v3/group': {
    POST: 'contact.group.create',
  },
  '/contact/v3/group/{group_id}': {
    PATCH: 'contact.group.patch',
    GET: 'contact.group.get',
    DELETE: 'contact.group.delete',
  },
  '/contact/v3/group/simplelist': {
    GET: { name: 'contact.group.simplelist', pagination: { argIndex: 0, itemsKey: 'grouplist' } },
  },
  '/contact/v3/group/member_belong': {
    GET: { name: 'contact.group.memberBelong', pagination: { argIndex: 0, itemsKey: 'group_list' } },
  },
  '/contact/v3/custom_attrs': {
    GET: { name: 'contact.customAttr.list', pagination: { argIndex: 0 } },
  },
  '/contact/v3/employee_type_enums': {
    POST: 'contact.employeeTypeEnum.create',
    GET: { name: 'contact.employeeTypeEnum.list', pagination: { argIndex: 0 } },
  },
  '/contact/v3/employee_type_enums/{enum_id}': {
    PUT: 'contact.employeeTypeEnum.update',
    DELETE: 'contact.employeeTypeEnum.delete',
  },
  '/contact/v3/departments': {
    POST: 'contact.department.create',
    GET: { name: 'contact.department.list', pagination: { argIndex: 0 } },
  },
  '/contact/v3/departments/{department_id}': {
    PATCH: 'contact.department.patch',
    PUT: 'contact.department.update',
    GET: 'contact.department.get',
    DELETE: 'contact.department.delete',
  },
  '/contact/v3/departments/{department_id}/update_department_id': {
    PATCH: 'contact.department.updateDepartmentId',
  },
  '/contact/v3/departments/unbind_department_chat': {
    POST: 'contact.department.unbindDepartmentChat',
  },
  '/contact/v3/departments/batch': {
    GET: 'contact.department.batch',
  },
  '/contact/v3/departments/{department_id}/children': {
    GET: { name: 'contact.department.children', pagination: { argIndex: 1 } },
  },
  '/contact/v3/departments/parent': {
    GET: { name: 'contact.department.parent', pagination: { argIndex: 0 } },
  },
  '/contact/v3/departments/search': {
    POST: { name: 'contact.department.search', pagination: { argIndex: 1 } },
  },
  '/contact/v3/unit': {
    POST: 'contact.unit.create',
    GET: { name: 'contact.unit.list', pagination: { argIndex: 0, itemsKey: 'unitlist' } },
  },
  '/contact/v3/unit/{unit_id}': {
    PATCH: 'contact.unit.patch',
    GET: 'contact.unit.get',
    DELETE: 'contact.unit.delete',
  },
  '/contact/v3/unit/bind_department': {
    POST: 'contact.unit.bindDepartment',
  },
  '/contact/v3/unit/unbind_department': {
    POST: 'contact.unit.unbindDepartment',
  },
  '/contact/v3/unit/list_department': {
    GET: { name: 'contact.unit.listDepartment', pagination: { argIndex: 0, itemsKey: 'departmentlist' } },
  },
  '/contact/v3/group/{group_id}/member/add': {
    POST: 'contact.group.member.add',
  },
  '/contact/v3/group/{group_id}/member/batch_add': {
    POST: 'contact.group.member.batchAdd',
  },
  '/contact/v3/group/{group_id}/member/simplelist': {
    GET: { name: 'contact.group.member.simplelist', pagination: { argIndex: 1, itemsKey: 'memberlist' } },
  },
  '/contact/v3/group/{group_id}/member/remove': {
    POST: 'contact.group.member.remove',
  },
  '/contact/v3/group/{group_id}/member/batch_remove': {
    POST: 'contact.group.member.batchRemove',
  },
  '/contact/v3/functional_roles': {
    POST: 'contact.functionalRole.create',
  },
  '/contact/v3/functional_roles/{role_id}': {
    PUT: 'contact.functionalRole.update',
    DELETE: 'contact.functionalRole.delete',
  },
  '/contact/v3/functional_roles/{role_id}/members/batch_create': {
    POST: 'contact.functionalRole.member.batchCreate',
  },
  '/contact/v3/functional_roles/{role_id}/members/scopes': {
    PATCH: 'contact.functionalRole.member.scopes',
  },
  '/contact/v3/functional_roles/{role_id}/members/{member_id}': {
    GET: 'contact.functionalRole.member.get',
  },
  '/contact/v3/functional_roles/{role_id}/members': {
    GET: { name: 'contact.functionalRole.member.list', pagination: { argIndex: 1, itemsKey: 'members' } },
  },
  '/contact/v3/functional_roles/{role_id}/members/batch_delete': {
    PATCH: 'contact.functionalRole.member.batchDelete',
  },
  '/contact/v3/job_levels': {
    POST: 'contact.jobLevel.create',
    GET: { name: 'contact.jobLevel.list', pagination: { argIndex: 0 } },
  },
  '/contact/v3/job_levels/{job_level_id}': {
    PUT: 'contact.jobLevel.update',
    GET: 'contact.jobLevel.get',
    DELETE: 'contact.jobLevel.delete',
  },
  '/contact/v3/job_families': {
    POST: 'contact.jobFamily.create',
    GET: { name: 'contact.jobFamily.list', pagination: { argIndex: 0 } },
  },
  '/contact/v3/job_families/{job_family_id}': {
    PUT: 'contact.jobFamily.update',
    GET: 'contact.jobFamily.get',
    DELETE: 'contact.jobFamily.delete',
  },
  '/contact/v3/job_titles/{job_title_id}': {
    GET: 'contact.jobTitle.get',
  },
  '/contact/v3/job_titles': {
    GET: { name: 'contact.jobTitle.list', pagination: { argIndex: 0 } },
  },
  '/contact/v3/work_cities/{work_city_id}': {
    GET: 'contact.workCity.get',
  },
  '/contact/v3/work_cities': {
    GET: { name: 'contact.workCity.list', pagination: { argIndex: 0 } },
  },
})
