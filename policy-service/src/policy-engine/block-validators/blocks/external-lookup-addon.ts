import { BlockValidator, IBlockProp } from '../../block-validators/index.js';
import { CommonBlock } from './common.js';

/**
 * External lookup addon. Its place (under a Request block), the data source, the mapping and the columns are
 * checked with the other data source references of the policy (`validateExternalData`).
 */
export class ExternalLookupAddon {
    /**
     * Block type
     */
    public static readonly blockType: string = 'externalLookupAddon';

    /**
     * Validate block options
     * @param validator
     * @param ref
     */
    public static async validate(validator: BlockValidator, ref: IBlockProp): Promise<void> {
        try {
            await CommonBlock.validate(validator, ref);
            if (!ref.options.dataSource) {
                validator.addError('Data source is not selected');
            }
            if (!ref.options.sourceName) {
                validator.addError('Source name is empty');
            }
            if (!ref.options.recordName) {
                validator.addError('Record name is empty');
            }
        } catch (error) {
            validator.addError(`Unhandled exception ${validator.getErrorMessage(error)}`);
        }
    }
}
