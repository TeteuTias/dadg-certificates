import { ObjectId } from "bson";
import type { QueryFilter } from "mongoose";
import type { IEventParticipant } from "@/lib/models/EventParticipant";

/**
 * Filtro das inscrições de um perfil. As novas apontam para o perfil; as
 * antigas guardam apenas o ID da conta Auth0 em `owner`.
 */
export function participantOwnerFilter(profile: {
  _id: unknown;
  authSubject: string;
}): QueryFilter<IEventParticipant> {
  const profileId = profile._id as IEventParticipant["profileId"];
  const legacy = profile.authSubject.match(/^auth0\|([a-f0-9]{24})$/i)?.[1];
  return legacy
    ? {
        $or: [
          { profileId },
          { profileId: { $exists: false }, owner: new ObjectId(legacy) },
        ],
      }
    : { profileId };
}
