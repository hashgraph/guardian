import { BlockValidator, IBlockProp } from '../../block-validators/index.js';
import { CommonBlock } from './common.js';

/**
 * Policy roles block
 */
export class PolicyRolesBlock {
    /**
     * Block type
     */
    public static readonly blockType: string = 'policyRolesBlock';

    /**
     * Validate block options
     * @param validator
     * @param config
     */
    public static async validate(validator: BlockValidator, ref: IBlockProp): Promise<void> {
        try {
            if (!validator.isRootChild()) {
                validator.addError('Roles block must be a direct child of the root container');
            }
            await CommonBlock.validate(validator, ref);
        } catch (error) {
            validator.addError(
                `Unhandled exception ${validator.getErrorMessage(error)}`
            );
        }
    }
}
