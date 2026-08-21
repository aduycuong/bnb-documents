import type { Unkey } from "@unkey/api";

type UnkeyVerifyData = Awaited<
  ReturnType<InstanceType<typeof Unkey>["keys"]["verifyKey"]>
>["data"];

export type AppVariables = {
  unkey: UnkeyVerifyData;
};
