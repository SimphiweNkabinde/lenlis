import { CheckIcon, InfoIcon } from "lucide-react"
import {
    Popover,
    PopoverContent,
    PopoverDescription,
    PopoverHeader,
    PopoverTrigger,
} from "@/components/ui/popover"
import {
    Progress,
    ProgressLabel,
    ProgressValue,
} from "@/components/ui/progress"

export function ProgressWithLabel() {
    return (
        <Progress value={56} className="w-full max-w-sm">
            <ProgressLabel>Upload progress</ProgressLabel>
            <ProgressValue />
        </Progress>
    )
}

import { Button } from "@base-ui/react"

type Props = {
    showCheckboxes: boolean,
    totalItems: number,
    checkedItems: number | null,
    showQuantity: boolean,
    totalQuantity: number,
    checkedQuantity: number
}
export default function ListMetrics({ showCheckboxes, checkedItems, totalItems, showQuantity, checkedQuantity, totalQuantity }: Props) {
    return (
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <p className="flex">
                {showCheckboxes &&
                    <span className="flex items-center gap-1">
                        <CheckIcon className="size-3" /> {checkedItems}/
                    </span>
                }
                {totalItems} items
            </p>
            <div className="flex items-center gap-1">
                {showQuantity &&
                    <div>
                        {showCheckboxes ?
                            <p>
                                {checkedQuantity?.toLocaleString()} / {totalQuantity.toLocaleString()}
                            </p>
                            :
                            <>{totalQuantity.toLocaleString()} total</>}
                    </div>
                }
                {(showCheckboxes && showQuantity) && <Popover>
                    <PopoverTrigger render={<Button />}>
                        <InfoIcon className="size-4" />
                    </PopoverTrigger>
                    <PopoverContent>
                        <PopoverHeader>
                            <Progress value={(checkedQuantity / totalQuantity) * 100} className="w-full max-w-sm">
                                <ProgressLabel className="text-muted-foreground">{checkedQuantity?.toLocaleString()} / {totalQuantity.toLocaleString()}</ProgressLabel>
                                <ProgressValue />
                            </Progress>
                            <PopoverDescription className="mt-2">
                                {(totalQuantity - checkedQuantity).toLocaleString()} left
                            </PopoverDescription>
                        </PopoverHeader>
                    </PopoverContent>
                </Popover>}
            </div>

        </div>
    )
}