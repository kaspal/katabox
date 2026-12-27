// The large picture for the Learn pages, which hold the engine already.
import { ShowcaseFrame, type ShowcaseProps } from "./ShowcaseFrame";
import ShowcaseScene from "./ShowcaseScene";

export default function Showcase(props: ShowcaseProps) {
  return <ShowcaseFrame {...props} Scene={ShowcaseScene} />;
}
