import { NativeTabs } from "expo-router/native-tabs";
import { colors } from "@/ui/theme";

export default function TabsLayout() {
  return (
    <NativeTabs tintColor={colors.shelf} backgroundColor={colors.paper} indicatorColor={colors.sageSoft}
      iconColor={{ default: colors.muted, selected: colors.shelf }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="books.vertical" md="auto_stories" />
        <NativeTabs.Trigger.Label>Discover</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="campus">
        <NativeTabs.Trigger.Icon sf="graduationcap" md="school" />
        <NativeTabs.Trigger.Label>Campus</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="create">
        <NativeTabs.Trigger.Icon sf="plus.circle" md="add_circle" />
        <NativeTabs.Trigger.Label>Create</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="you">
        <NativeTabs.Trigger.Icon sf="person" md="person" />
        <NativeTabs.Trigger.Label>You</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
